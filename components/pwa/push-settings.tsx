"use client";

import * as React from "react";
import { BellRing, Loader2, Smartphone } from "lucide-react";

import { Button } from "@/components/ui/button";
import { haptics } from "@/lib/haptics";
import { isIosWebkit } from "@/lib/platform";
import {
  getExistingPushSubscription,
  subscribeToPush,
  unsubscribeFromPush,
} from "@/lib/push";
import { useIsStandalone } from "@/lib/pwa";
import { isSecretiveMode } from "@/lib/secretive";
import { cn } from "@/lib/utils";

type PushStatus =
  | "checking"
  | "unsupported"
  | "subscribed"
  | "unsubscribed"
  | "denied"
  | "error";

export function PushSettings() {
  const standalone = useIsStandalone();
  const [status, setStatus] = React.useState<PushStatus>("checking");
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    let cancelled = false;
    (async () => {
      if (
        !("serviceWorker" in navigator) ||
        !("PushManager" in window) ||
        !("Notification" in window)
      ) {
        if (!cancelled) setStatus("unsupported");
        return;
      }
      try {
        const subscription = await getExistingPushSubscription();
        if (!cancelled) {
          setStatus(subscription ? "subscribed" : "unsubscribed");
        }
      } catch {
        if (!cancelled) setStatus("error");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const iosNeedsInstall = isIosWebkit() && !standalone;
  const appMode = isSecretiveMode() ? "Secretive (Stocks)" : "Normal (Scaat)";

  const enable = async () => {
    haptics.light();
    setError(null);
    if (iosNeedsInstall) {
      setError(
        "Add to Home Screen first to turn on iPhone lock-screen notifications.",
      );
      return;
    }
    setBusy(true);
    try {
      const subscription = await subscribeToPush();
      const response = await fetch("/api/push/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          subscription: subscription.toJSON(),
          app_mode: isSecretiveMode() ? "secretive" : "normal",
        }),
      });
      const json = (await response.json()) as { error?: string };
      if (!response.ok) {
        throw new Error(json.error ?? "Could not save this device.");
      }
      setStatus("subscribed");
      window.dispatchEvent(new Event("scaat:push-changed"));
      haptics.success();
    } catch (cause) {
      haptics.error();
      setError(
        cause instanceof Error ? cause.message : "Could not enable push.",
      );
      if (
        typeof Notification !== "undefined" &&
        Notification.permission === "denied"
      ) {
        setStatus("denied");
      }
    } finally {
      setBusy(false);
    }
  };

  const disable = async () => {
    haptics.medium();
    setBusy(true);
    setError(null);
    try {
      await unsubscribeFromPush();
      setStatus("unsubscribed");
      window.dispatchEvent(new Event("scaat:push-changed"));
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Could not disable push.",
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rounded-xl border border-border bg-black/30 p-3">
      <div className="flex items-start gap-2">
        <BellRing className="mt-0.5 size-3.5 shrink-0 text-[#7CC0FF]" />
        <div className="min-w-0 flex-1">
          <p className="text-xs font-medium">Push on this device</p>
          <p className="mt-0.5 text-[11px] leading-relaxed text-muted-foreground">
            {status === "checking"
              ? "Checking this device…"
              : status === "subscribed"
                ? `On for ${appMode}.`
                : `Registers for ${appMode}.`}
          </p>
        </div>
      </div>

      {status === "unsupported" ? (
        <p className="mt-2 text-[11px] leading-relaxed text-muted-foreground">
          This browser doesn’t support web push.
        </p>
      ) : iosNeedsInstall ? (
        <p className="mt-2 flex items-start gap-1.5 rounded-lg bg-white/[0.03] p-2 text-[11px] leading-relaxed text-muted-foreground">
          <Smartphone className="mt-0.5 size-3 shrink-0" />
          Add to Home Screen first to turn on iPhone lock-screen notifications.
        </p>
      ) : (
        <Button
          size="sm"
          variant={status === "subscribed" ? "secondary" : "default"}
          className="mt-2 h-8 w-full text-[11px]"
          onClick={() => void (status === "subscribed" ? disable() : enable())}
          disabled={busy || status === "checking"}
        >
          {busy ? (
            <Loader2 className="size-3 animate-spin" />
          ) : (
            <BellRing className="size-3" />
          )}
          {status === "subscribed"
            ? "Push enabled · Turn off"
            : "Enable Push on This Device"}
        </Button>
      )}

      {error ? (
        <p className="mt-2 text-[10px] leading-relaxed text-[#ff8a8a]">
          {error}
        </p>
      ) : null}
      <p
        className={cn(
          "mt-2 text-[10px] leading-relaxed text-white/25",
          status === "denied" && "text-[#ff8a8a]",
        )}
      >
        {status === "denied"
          ? "Notifications are blocked in browser settings."
          : "iOS only allows this from an installed Home Screen app."}
      </p>
    </div>
  );
}
