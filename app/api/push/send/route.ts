import { NextResponse } from "next/server";
import { sendNotification, setVapidDetails } from "web-push";

import { createAdminClient, createClient } from "@/lib/supabase/server";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const STOCKS_ALERTS = [
  "NVDA +2.41% • Price alert triggered",
  "AAPL crossed $242.50",
  "TSLA -1.85% • Unusual volume",
  "MSFT +1.12% • Watchlist update",
  "AMD +3.08% • Momentum alert",
  "BTC-USD +1.24% • Price target hit",
  "META -0.92% • Volume spike",
  "S&P 500 +0.64% • Market moving",
  "AMZN +0.78% • Watchlist update",
  "NFLX -1.31% • Price alert triggered",
];

function secretivePayload() {
  const body =
    STOCKS_ALERTS[Math.floor(Math.random() * STOCKS_ALERTS.length)] ??
    "Watchlist update";
  return {
    title: "Stocks",
    body,
    icon: "/icons/stocks-192.png",
    badge: "/icons/stocks-192.png",
    url: "/markets",
    tag: `stocks-${Date.now()}`,
  };
}

export async function POST(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = (await request.json().catch(() => null)) as {
    conversationId?: unknown;
    messageId?: unknown;
  } | null;
  const conversationId =
    typeof body?.conversationId === "string" ? body.conversationId : "";
  const messageId = typeof body?.messageId === "string" ? body.messageId : "";
  if (
    !UUID_PATTERN.test(conversationId) ||
    !UUID_PATTERN.test(messageId)
  ) {
    return NextResponse.json({ error: "Invalid message." }, { status: 400 });
  }

  const { data: message } = await supabase
    .from("messages")
    .select("id, sender_id, type, ciphertext, iv, is_view_once")
    .eq("id", messageId)
    .eq("conversation_id", conversationId)
    .maybeSingle();
  if (!message || message.sender_id !== user.id) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  const subject = process.env.VAPID_SUBJECT || "mailto:desertncamel@gmail.com";
  if (!publicKey || !privateKey) {
    return NextResponse.json(
      { error: "Push is not configured." },
      { status: 503 },
    );
  }

  const admin = createAdminClient();
  if (!admin) {
    return NextResponse.json(
      { error: "Service role is not configured." },
      { status: 503 },
    );
  }

  setVapidDetails(subject, publicKey, privateKey);

  const { data: members } = await admin
    .from("conversation_members")
    .select("user_id, nickname, is_muted")
    .eq("conversation_id", conversationId);
  const memberIds = (members ?? []).map((member) => member.user_id as string);
  const recipientIds = memberIds.filter((id) => id !== user.id);
  if (recipientIds.length === 0) return NextResponse.json({ sent: 0 });

  const mutedIds = new Set(
    (members ?? [])
      .filter((member) => member.is_muted === true)
      .map((member) => member.user_id as string),
  );

  const [profilesResult, conversationResult] = await Promise.all([
    admin
      .from("profiles")
      .select("id, notifications_enabled, display_name, avatar_url")
      .in("id", memberIds),
    admin
      .from("conversations")
      .select("is_group, group_name, group_avatar")
      .eq("id", conversationId)
      .maybeSingle(),
  ]);

  const profiles = profilesResult.data ?? [];
  const enabledIds = profiles
    .filter(
      (profile) =>
        recipientIds.includes(profile.id as string) &&
        profile.notifications_enabled !== false,
    )
    .map((profile) => profile.id as string);
  if (enabledIds.length === 0) return NextResponse.json({ sent: 0 });

  const conversation = conversationResult.data;
  const senderMembership = (members ?? []).find(
    (member) => member.user_id === user.id,
  );
  const senderProfile = profiles.find((profile) => profile.id === user.id);
  const senderName =
    (senderMembership?.nickname as string | null) ||
    (senderProfile?.display_name as string) ||
    "Someone";
  const groupName = conversation?.is_group
    ? (conversation.group_name as string | null) || "Group chat"
    : null;
  const avatarUrl = conversation?.is_group
    ? (conversation.group_avatar as string | null) ||
      "/icons/scaat-192.png"
    : (senderProfile?.avatar_url as string | null) || "/icons/scaat-192.png";

  const normalPayload: Record<string, unknown> = {
    mode: "normal",
    conversationId,
    isGroup: Boolean(conversation?.is_group),
    groupName,
    senderName,
    avatarUrl,
    type: message.type,
    isViewOnce: Boolean(message.is_view_once),
    ciphertext: message.ciphertext,
    iv: message.iv,
    url: `/?chat=${conversationId}`,
    icon: avatarUrl,
    badge: "/icons/scaat-192.png",
    tag: `chat-${conversationId}`,
  };
  if (JSON.stringify(normalPayload).length > 3800) {
    delete normalPayload.ciphertext;
    delete normalPayload.iv;
  }

  const { data: subscriptions } = await admin
    .from("push_subscriptions")
    .select(
      "id, user_id, endpoint, p256dh, auth, app_mode, is_foreground, last_foreground_at",
    )
    .in("user_id", enabledIds);

  let sent = 0;
  await Promise.all(
    (subscriptions ?? []).map(async (subscription) => {
      if (mutedIds.has(subscription.user_id as string)) return;

      const isRecentlyActive =
        subscription.is_foreground === true &&
        subscription.last_foreground_at != null &&
        Date.now() -
          new Date(subscription.last_foreground_at as string).getTime() <
          45_000;
      if (isRecentlyActive) return;

      const payload =
        subscription.app_mode === "secretive"
          ? secretivePayload()
          : normalPayload;
      try {
        await sendNotification(
          {
            endpoint: subscription.endpoint as string,
            keys: {
              p256dh: subscription.p256dh as string,
              auth: subscription.auth as string,
            },
          },
          JSON.stringify(payload),
        );
        sent += 1;
      } catch (error) {
        const statusCode = (error as { statusCode?: number }).statusCode;
        if (statusCode === 404 || statusCode === 410) {
          await admin
            .from("push_subscriptions")
            .delete()
            .eq("id", subscription.id);
        }
      }
    }),
  );

  return NextResponse.json({ sent });
}
