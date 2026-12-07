"use client";

import * as React from "react";

/** SSR-safe media query hook backed by an external store. */
export function useMediaQuery(query: string, serverValue = false) {
  const subscribe = React.useCallback(
    (onChange: () => void) => {
      const mediaQuery = window.matchMedia(query);
      mediaQuery.addEventListener("change", onChange);
      return () => mediaQuery.removeEventListener("change", onChange);
    },
    [query],
  );
  const getSnapshot = React.useCallback(
    () => window.matchMedia(query).matches,
    [query],
  );
  const getServerSnapshot = React.useCallback(
    () => serverValue,
    [serverValue],
  );
  return React.useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}
