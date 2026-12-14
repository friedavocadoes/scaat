"use client";

import * as React from "react";

import { isOauthPending, isSecretiveMode, panicToStocks } from "@/lib/secretive";

/**
 * In Secretive Mode, backgrounding the app must never show chat content in
 * the app switcher. During an OAuth handshake we stay alive, because iOS
 * briefly backgrounds the PWA while the Google sheet is open.
 */
export function SecretiveGuard() {
  React.useEffect(() => {
    const wipe = () => {
      if (!isSecretiveMode()) return;
      if (isOauthPending()) return;
      panicToStocks();
    };
    const onVisibility = () => {
      if (document.visibilityState === "hidden") wipe();
    };
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", wipe);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", wipe);
    };
  }, []);

  return null;
}
