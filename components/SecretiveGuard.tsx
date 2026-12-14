"use client";

import * as React from "react";

import {
  isMediaPickerPending,
  isOauthPending,
  isSecretiveMode,
  panicToStocks,
} from "@/lib/secretive";

/**
 * In Secretive Mode, backgrounding the app must never show chat content in
 * the app switcher. During an OAuth handshake we stay alive, because iOS
 * briefly backgrounds the PWA while the Google sheet is open.
 */
export function SecretiveGuard() {
  React.useEffect(() => {
    const wipe = () => {
      if (!isSecretiveMode()) return;
      if (isOauthPending() || isMediaPickerPending()) return;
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

  // Keep the tab disguised as Stocks everywhere in Secretive Mode, including
  // the login/landing screens. Metadata updates are overridden as they happen.
  React.useEffect(() => {
    const enforce = () => {
      if (!isSecretiveMode()) return;
      if (document.title !== "Stocks") document.title = "Stocks";
    };
    enforce();
    const observer = new MutationObserver(enforce);
    observer.observe(document.head, {
      childList: true,
      subtree: true,
      characterData: true,
    });
    window.addEventListener("scaat:secretive-changed", enforce);
    return () => {
      observer.disconnect();
      window.removeEventListener("scaat:secretive-changed", enforce);
    };
  }, []);

  return null;
}
