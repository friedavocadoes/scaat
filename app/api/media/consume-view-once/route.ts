import { NextResponse } from "next/server";

import { createAdminClient, createClient } from "@/lib/supabase/server";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function POST(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = (await request.json().catch(() => null)) as {
    messageId?: unknown;
  } | null;
  const messageId =
    typeof body?.messageId === "string" ? body.messageId : "";
  if (!UUID_PATTERN.test(messageId)) {
    return NextResponse.json({ error: "Invalid message." }, { status: 400 });
  }

  // RLS verifies the caller is an approved member of this conversation.
  const { data: message } = await supabase
    .from("messages")
    .select(
      "id, conversation_id, sender_id, viewed_by, storage_path, is_expired, is_view_once",
    )
    .eq("id", messageId)
    .maybeSingle();
  if (!message) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  if (!message.is_view_once) {
    return NextResponse.json(
      { error: "Not a view-once message." },
      { status: 400 },
    );
  }

  const viewed: Array<{ user_id: string; viewed_at: string }> =
    Array.isArray(message.viewed_by) ? message.viewed_by : [];
  if (message.is_expired) {
    return NextResponse.json({ viewedBy: viewed, isExpired: true });
  }
  if (message.sender_id === user.id) {
    return NextResponse.json({ viewedBy: viewed, isExpired: false });
  }

  const admin = createAdminClient();
  if (!admin) {
    return NextResponse.json(
      { error: "Service role is not configured." },
      { status: 503 },
    );
  }

  if (!viewed.some((entry) => entry.user_id === user.id)) {
    viewed.push({ user_id: user.id, viewed_at: new Date().toISOString() });
    const { error } = await admin
      .from("messages")
      .update({ viewed_by: viewed })
      .eq("id", messageId);
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
  }

  const { data: members } = await admin
    .from("conversation_members")
    .select("user_id")
    .eq("conversation_id", message.conversation_id);
  const recipients = (members ?? [])
    .map((member) => member.user_id as string)
    .filter((id) => id !== message.sender_id);
  const viewedIds = new Set(viewed.map((entry) => entry.user_id));
  const allViewed =
    recipients.length > 0 && recipients.every((id) => viewedIds.has(id));

  if (allViewed) {
    if (message.storage_path) {
      const { error: storageError } = await admin.storage
        .from("chat-media")
        .remove([message.storage_path]);
      if (storageError) {
        console.error("[view-once] storage delete failed:", storageError.message);
      }
    }
    await admin
      .from("messages")
      .update({
        is_expired: true,
        storage_path: null,
        ciphertext: "expired",
        iv: "",
      })
      .eq("id", messageId);
  }

  return NextResponse.json({ viewedBy: viewed, isExpired: allViewed });
}
