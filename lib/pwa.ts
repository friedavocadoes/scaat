import * as React from "react";

export type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
};

export function isStandalone() {
  if (typeof window === "undefined") return false;
  const iosStandalone = (
    window.navigator as Navigator & { standalone?: boolean }
  ).standalone;
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    window.matchMedia("(display-mode: fullscreen)").matches ||
    iosStandalone === true
  );
}

export function useIsStandalone() {
  const subscribe = React.useCallback((onChange: () => void) => {
    const query = window.matchMedia("(display-mode: standalone)");
    query.addEventListener("change", onChange);
    window.addEventListener("appinstalled", onChange);
    return () => {
      query.removeEventListener("change", onChange);
      window.removeEventListener("appinstalled", onChange);
    };
  }, []);
  return React.useSyncExternalStore(
    subscribe,
    () => isStandalone(),
    () => false,
  );
}

export function isIosDevice() {
  if (typeof navigator === "undefined") return false;
  return (
    /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)
  );
}
