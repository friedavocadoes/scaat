import { NextResponse, type NextRequest } from "next/server";

import { createAdminClient, createClient } from "@/lib/supabase/server";

const USERNAME_PATTERN = /^[a-z0-9._]{3,30}$/;
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const STORAGE_BUCKETS = ["avatars", "chat-wallpapers", "chat-media"] as const;

async function requireGod() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;
  const { data: isGod } = await supabase.rpc("is_god_admin");
  return isGod === true ? user : null;
}

function forbidden() {
  return NextResponse.json({ error: "Forbidden" }, { status: 403 });
}

function missingServiceRole() {
  return NextResponse.json(
    {
      error:
        "This action needs SUPABASE_SERVICE_ROLE_KEY on the server.",
    },
    { status: 503 },
  );
}

async function deleteStorageFolder(
  admin: NonNullable<ReturnType<typeof createAdminClient>>,
  bucket: (typeof STORAGE_BUCKETS)[number],
  prefix: string,
  depth = 0,
) {
  if (depth > 5) return;
  const { data, error } = await admin.storage
    .from(bucket)
    .list(prefix, { limit: 1000 });
  if (error || !data?.length) return;

  const files = data
    .filter((item) => item.id && item.metadata)
    .map((item) => `${prefix}/${item.name}`);
  const folders = data
    .filter((item) => !item.id || !item.metadata)
    .map((item) => `${prefix}/${item.name}`);

  if (files.length > 0) {
    await admin.storage.from(bucket).remove(files);
  }
  for (const folder of folders) {
    await deleteStorageFolder(admin, bucket, folder, depth + 1);
  }
}

export async function GET() {
  const caller = await requireGod();
  if (!caller) return forbidden();
  const admin = createAdminClient();
  if (!admin) return missingServiceRole();

  const { data: accounts, error } = await admin
    .from("login_accounts")
    .select("username, user_id, auth_email, passcode_hash, created_at")
    .order("created_at", { ascending: false });
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  const userIds = (accounts ?? []).map((account) => account.user_id as string);
  const profilesById = new Map<
    string,
    {
      id: string;
      display_name: string;
      avatar_url: string | null;
      is_hidden: boolean;
    }
  >();
  if (userIds.length > 0) {
    const { data: profiles } = await admin
      .from("profiles")
      .select("id, display_name, avatar_url, is_hidden")
      .in("id", userIds);
    for (const profile of profiles ?? []) {
      profilesById.set(profile.id as string, {
        id: profile.id as string,
        display_name: profile.display_name as string,
        avatar_url: (profile.avatar_url as string | null) ?? null,
        is_hidden: Boolean(profile.is_hidden),
      });
    }
  }

  return NextResponse.json({
    accounts: (accounts ?? []).map((account) => ({
      username: account.username,
      userId: account.user_id,
      email: account.auth_email,
      passcodeSet: Boolean(account.passcode_hash),
      createdAt: account.created_at,
      profile: profilesById.get(account.user_id as string) ?? null,
    })),
  });
}

export async function POST(request: NextRequest) {
  const caller = await requireGod();
  if (!caller) return forbidden();
  const admin = createAdminClient();
  if (!admin) return missingServiceRole();

  const body = (await request.json().catch(() => null)) as {
    username?: unknown;
  } | null;
  const username =
    typeof body?.username === "string"
      ? body.username.trim().replace(/^@/, "").toLowerCase()
      : "";

  if (!USERNAME_PATTERN.test(username)) {
    return NextResponse.json(
      { error: "3–30 chars: lowercase letters, numbers, dots, underscores." },
      { status: 400 },
    );
  }
  if (username === "creator") {
    return NextResponse.json(
      { error: "@creator is reserved for the creator account." },
      { status: 400 },
    );
  }

  const { data: existingAccount } = await admin
    .from("login_accounts")
    .select("username")
    .eq("username", username)
    .maybeSingle();
  if (existingAccount) {
    return NextResponse.json(
      { error: "That username already has a login account." },
      { status: 409 },
    );
  }

  const { data: existingProfile } = await admin
    .from("profiles")
    .select("id")
    .eq("username", username)
    .maybeSingle();
  if (existingProfile) {
    return NextResponse.json(
      { error: "That username already belongs to a profile." },
      { status: 409 },
    );
  }

  const authEmail = `${username}@scaat-login.invalid`;
  const { data: allowlisted } = await admin
    .from("allowed_emails")
    .select("email")
    .eq("email", authEmail)
    .maybeSingle();

  if (!allowlisted) {
    const { error: allowError } = await admin
      .from("allowed_emails")
      .insert({ email: authEmail });
    if (allowError) {
      return NextResponse.json(
        { error: allowError.message },
        { status: 500 },
      );
    }
  }

  let createdUserId: string | null = null;
  try {
    const { data: created, error: createError } =
      await admin.auth.admin.createUser({
        email: authEmail,
        email_confirm: true,
        password: crypto.randomUUID(),
        user_metadata: {
          scaat_username_login: true,
          username,
        },
      });
    if (createError || !created.user) {
      throw new Error(createError?.message ?? "Could not create the user.");
    }
    createdUserId = created.user.id;

    const { error: insertError } = await admin.from("login_accounts").insert({
      username,
      user_id: created.user.id,
      auth_email: authEmail,
    });
    if (insertError) throw new Error(insertError.message);

    return NextResponse.json({ username, userId: created.user.id }, { status: 201 });
  } catch (cause) {
    if (createdUserId) await admin.auth.admin.deleteUser(createdUserId);
    return NextResponse.json(
      {
        error:
          cause instanceof Error
            ? cause.message
            : "Could not create the login account.",
      },
      { status: 500 },
    );
  } finally {
    if (!allowlisted) {
      await admin.from("allowed_emails").delete().eq("email", authEmail);
    }
  }
}

export async function DELETE(request: NextRequest) {
  const caller = await requireGod();
  if (!caller) return forbidden();
  const admin = createAdminClient();
  if (!admin) return missingServiceRole();

  const userId = request.nextUrl.searchParams.get("userId") ?? "";
  if (!UUID_PATTERN.test(userId)) {
    return NextResponse.json({ error: "Invalid user id." }, { status: 400 });
  }
  if (userId === caller.id) {
    return NextResponse.json(
      { error: "You cannot delete your own account." },
      { status: 400 },
    );
  }

  const { data: target } = await admin
    .from("profiles")
    .select("email, username")
    .eq("id", userId)
    .maybeSingle();

  if (
    target &&
    (String(target.email).toLowerCase() === "desertncamel@gmail.com" ||
      String(target.username).toLowerCase() === "creator")
  ) {
    return NextResponse.json(
      { error: "The creator account cannot be deleted." },
      { status: 400 },
    );
  }

  for (const bucket of STORAGE_BUCKETS) {
    try {
      await deleteStorageFolder(admin, bucket, userId);
    } catch (cause) {
      console.error(`[admin] storage cleanup failed for ${bucket}:`, cause);
    }
  }

  const { error: purgeError } = await admin.rpc("purge_user_data", {
    target_user: userId,
  });
  if (purgeError) {
    return NextResponse.json({ error: purgeError.message }, { status: 500 });
  }

  const { error: authError } = await admin.auth.admin.deleteUser(userId);
  if (authError) {
    return NextResponse.json(
      {
        error: `Data was purged, but the auth user could not be deleted: ${authError.message}`,
      },
      { status: 500 },
    );
  }

  return NextResponse.json({ ok: true });
}
