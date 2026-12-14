import { NextResponse } from "next/server";

import { createAdminClient } from "@/lib/supabase/server";

const USERNAME_PATTERN = /^[a-z0-9._]{3,30}$/;
const WINDOW_MS = 10 * 60 * 1000;
const MAX_ATTEMPTS = 12;

const attempts = new Map<string, { count: number; resetAt: number }>();

function checkRateLimit(username: string) {
  const now = Date.now();
  const entry = attempts.get(username);
  if (!entry || entry.resetAt <= now) {
    attempts.set(username, { count: 0, resetAt: now + WINDOW_MS });
    return true;
  }
  return entry.count < MAX_ATTEMPTS;
}

function recordFailure(username: string) {
  const entry = attempts.get(username);
  if (entry) entry.count += 1;
}

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as {
    username?: unknown;
    code?: unknown;
  } | null;

  const username =
    typeof body?.username === "string"
      ? body.username.trim().replace(/^@/, "").toLowerCase()
      : "";
  const code =
    typeof body?.code === "string"
      ? body.code.trim()
      : typeof body?.code === "number"
        ? String(body.code)
        : "";

  if (!USERNAME_PATTERN.test(username)) {
    return NextResponse.json(
      { error: "Enter a valid @username." },
      { status: 400 },
    );
  }

  const admin = createAdminClient();
  if (!admin) {
    return NextResponse.json(
      {
        error:
          "Username login needs SUPABASE_SERVICE_ROLE_KEY on the server.",
      },
      { status: 503 },
    );
  }

  if (!checkRateLimit(username)) {
    return NextResponse.json(
      { error: "Too many attempts. Try again in a few minutes." },
      { status: 429 },
    );
  }

  const { data: account, error: accountError } = await admin
    .from("login_accounts")
    .select("username, auth_email, passcode_hash")
    .eq("username", username)
    .maybeSingle();

  if (accountError) {
    console.error("[login] account lookup failed:", accountError.message);
    return NextResponse.json(
      { error: "Could not check that account." },
      { status: 500 },
    );
  }

  let loginAccount = account;

  if (!loginAccount) {
    // Open sign-up: reserve the username on first use.
    const { data: existingProfile } = await admin
      .from("profiles")
      .select("id")
      .eq("username", username)
      .maybeSingle();
    if (existingProfile) {
      return NextResponse.json(
        {
          error:
            "That username belongs to an existing account. Use Google sign-in instead.",
        },
        { status: 401 },
      );
    }

    const authEmail = `${username}@scaat-login.invalid`;
    const { data: created, error: createError } =
      await admin.auth.admin.createUser({
        email: authEmail,
        email_confirm: true,
        password: crypto.randomUUID(),
        user_metadata: { scaat_username_login: true, username },
      });

    if (createError || !created.user) {
      // A concurrent request may have won the race.
      const { data: raced } = await admin
        .from("login_accounts")
        .select("username, auth_email, passcode_hash")
        .eq("username", username)
        .maybeSingle();
      if (!raced) {
        console.error("[login] signup failed:", createError?.message);
        return NextResponse.json(
          { error: "Could not create that account. Try again." },
          { status: 500 },
        );
      }
      loginAccount = raced;
    } else {
      const { data: inserted, error: insertError } = await admin
        .from("login_accounts")
        .insert({
          username,
          user_id: created.user.id,
          auth_email: authEmail,
        })
        .select("username, auth_email, passcode_hash")
        .single();
      if (insertError) {
        await admin.auth.admin.deleteUser(created.user.id);
        return NextResponse.json(
          { error: "Could not reserve that username." },
          { status: 500 },
        );
      }
      loginAccount = inserted;
    }
  }

  if (!loginAccount) {
    return NextResponse.json(
      { error: "Could not create that account." },
      { status: 500 },
    );
  }

  const firstTime = !loginAccount.passcode_hash;

  if (!firstTime) {
    if (!/^\d{6}$/.test(code)) {
      return NextResponse.json(
        { error: "Enter your 6-digit passcode." },
        { status: 401 },
      );
    }
    const { data: valid, error: verifyError } = await admin.rpc(
      "verify_login_passcode",
      { p_username: username, p_code: code },
    );
    if (verifyError) {
      console.error("[login] passcode check failed:", verifyError.message);
      return NextResponse.json(
        { error: "Could not verify your passcode." },
        { status: 500 },
      );
    }
    if (valid !== true) {
      recordFailure(username);
      return NextResponse.json(
        { error: "That passcode is wrong." },
        { status: 401 },
      );
    }
    attempts.delete(username);
  } else {
    attempts.delete(username);
  }

  const { data: link, error: linkError } = await admin.auth.admin.generateLink({
    type: "magiclink",
    email: loginAccount.auth_email as string,
  });

  if (linkError || !link?.properties?.hashed_token) {
    console.error("[login] magic link failed:", linkError?.message);
    return NextResponse.json(
      { error: "Could not start your session. Try again." },
      { status: 500 },
    );
  }

  return NextResponse.json({
    tokenHash: link.properties.hashed_token,
    firstTime,
    username,
  });
}
