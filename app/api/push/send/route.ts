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

function normalPayload(conversationId: string) {
  return {
    title: "Scaat",
    body: "New encrypted message",
    icon: "/icons/scaat-192.png",
    badge: "/icons/scaat-192.png",
    url: "/",
    tag: `scaat-${conversationId}`,
  };
}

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
    .select("id, sender_id")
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
    .select("user_id")
    .eq("conversation_id", conversationId)
    .neq("user_id", user.id);
  const memberIds = (members ?? []).map((member) => member.user_id as string);
  if (memberIds.length === 0) return NextResponse.json({ sent: 0 });

  const { data: profiles } = await admin
    .from("profiles")
    .select("id, notifications_enabled")
    .in("id", memberIds);
  const enabledIds = (profiles ?? [])
    .filter((profile) => profile.notifications_enabled !== false)
    .map((profile) => profile.id as string);
  if (enabledIds.length === 0) return NextResponse.json({ sent: 0 });

  const { data: subscriptions } = await admin
    .from("push_subscriptions")
    .select(
      "id, endpoint, p256dh, auth, app_mode, is_foreground, last_foreground_at",
    )
    .in("user_id", enabledIds);

  let sent = 0;
  await Promise.all(
    (subscriptions ?? []).map(async (subscription) => {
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
          : normalPayload(conversationId);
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
