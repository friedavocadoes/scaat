"use client";

import * as React from "react";

function sendPresence(endpoint: string, active: boolean) {
  const payload = JSON.stringify({ endpoint, active });

  if (
    !active &&
    typeof navigator !== "undefined" &&
    typeof navigator.sendBeacon === "function"
  ) {
    const blob = new Blob([payload], { type: "text/plain;charset=UTF-8" });
    if (navigator.sendBeacon("/api/push/presence", blob)) return;
  }

  void fetch("/api/push/presence", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: payload,
    keepalive: !active,
  }).catch(() => undefined);
}

/**
 * Mounted only inside the authenticated Scaat chat UI. Keeps this device's
 * push subscription marked foreground while visible, and clears it the moment
 * the app is backgrounded so phone notifications resume.
 */
export function PushPresenceTracker() {
  const [endpoint, setEndpoint] = React.useState<string | null>(null);

  const refreshEndpoint = React.useCallback(async () => {
    if (!("serviceWorker" in navigator) || !("PushManager" in window)) return;
    try {
      const registration = await navigator.serviceWorker.ready;
      const subscription = await registration.pushManager.getSubscription();
      setEndpoint(subscription?.endpoint ?? null);
    } catch {
      setEndpoint(null);
    }
  }, []);

  React.useEffect(() => {
    const timer = setTimeout(() => void refreshEndpoint(), 0);
    const onChange = () => void refreshEndpoint();
    window.addEventListener("scaat:push-changed", onChange);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("scaat:push-changed", onChange);
    };
  }, [refreshEndpoint]);

  React.useEffect(() => {
    if (!endpoint) return;

    const markActive = () => {
      if (document.visibilityState !== "visible") return;
      sendPresence(endpoint, true);
    };
    const markInactive = () => sendPresence(endpoint, false);

    const onVisibility = () => {
      if (document.visibilityState === "visible") markActive();
      else markInactive();
    };

    if (document.visibilityState === "visible") markActive();
    const heartbeat = setInterval(markActive, 25_000);

    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", markInactive);
    // Fires before Secretive Mode clears cookies, so the beacon still carries
    // a valid session.
    window.addEventListener("scaat:wipe", markInactive);

    return () => {
      clearInterval(heartbeat);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", markInactive);
      window.removeEventListener("scaat:wipe", markInactive);
      markInactive();
    };
  }, [endpoint]);

  return null;
}
