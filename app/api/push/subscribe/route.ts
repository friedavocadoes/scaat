import { NextResponse, type NextRequest } from "next/server";

import { createClient } from "@/lib/supabase/server";

type SubscribeBody = {
  subscription?: {
    endpoint?: string;
    keys?: { p256dh?: string; auth?: string };
  };
  app_mode?: string;
};

export async function POST(request: NextRequest) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = (await request.json().catch(() => null)) as SubscribeBody | null;
  const endpoint = body?.subscription?.endpoint?.trim() ?? "";
  const p256dh = body?.subscription?.keys?.p256dh?.trim() ?? "";
  const auth = body?.subscription?.keys?.auth?.trim() ?? "";
  const appMode =
    body?.app_mode === "secretive"
      ? "secretive"
      : body?.app_mode === "normal"
        ? "normal"
        : null;

  if (!endpoint || !p256dh || !auth || !appMode) {
    return NextResponse.json(
      { error: "Invalid push subscription." },
      { status: 400 },
    );
  }

  const { data: existing, error: existingError } = await supabase
    .from("push_subscriptions")
    .select("id")
    .eq("endpoint", endpoint)
    .maybeSingle();

  if (existingError) {
    return NextResponse.json(
      { error: existingError.message },
      { status: 500 },
    );
  }

  const userAgent = request.headers.get("user-agent") ?? null;

  if (existing) {
    const { error } = await supabase
      .from("push_subscriptions")
      .update({
        p256dh,
        auth,
        app_mode: appMode,
        user_agent: userAgent,
        updated_at: new Date().toISOString(),
      })
      .eq("id", existing.id);
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
  } else {
    const { error } = await supabase.from("push_subscriptions").insert({
      user_id: user.id,
      endpoint,
      p256dh,
      auth,
      app_mode: appMode,
      user_agent: userAgent,
    });
    if (error) {
      return NextResponse.json(
        {
          error: error.message.toLowerCase().includes("duplicate")
            ? "This device is already registered to another account."
            : error.message,
        },
        { status: 409 },
      );
    }
  }

  return NextResponse.json({ ok: true });
}

export async function DELETE(request: NextRequest) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const endpoint = request.nextUrl.searchParams.get("endpoint") ?? "";
  if (!endpoint) {
    return NextResponse.json({ error: "Missing endpoint." }, { status: 400 });
  }
  const { error } = await supabase
    .from("push_subscriptions")
    .delete()
    .eq("user_id", user.id)
    .eq("endpoint", endpoint);
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
