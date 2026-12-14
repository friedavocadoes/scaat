"use client";

import * as React from "react";

/**
 * Tracks the visual viewport height. On iOS Safari the layout viewport does
 * not shrink when the keyboard opens, but the visual viewport does. Using this
 * for the chat shell keeps the composer directly above the keyboard.
 */
export function useVisualViewportHeight(): number | null {
  const subscribe = React.useCallback((onChange: () => void) => {
    const viewport = window.visualViewport;
    if (!viewport) return () => undefined;
    viewport.addEventListener("resize", onChange);
    viewport.addEventListener("scroll", onChange);
    return () => {
      viewport.removeEventListener("resize", onChange);
      viewport.removeEventListener("scroll", onChange);
    };
  }, []);

  const getSnapshot = React.useCallback(
    () => window.visualViewport?.height ?? window.innerHeight,
    [],
  );

  const getServerSnapshot = React.useCallback(() => null, []);

  return React.useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}
