"use client";

import * as React from "react";

export type VisualViewportState = {
  height: number;
  offsetTop: number;
  isKeyboardOpen: boolean;
};

/**
 * Single source of truth for the iOS/Android keyboard viewport.
 * Reads window.visualViewport inside requestAnimationFrame and resets the
 * accidental layout-viewport scroll Safari applies when focusing an editable.
 */
export function useVisualViewport(): VisualViewportState {
  const [state, setState] = React.useState<VisualViewportState>({
    height: 0,
    offsetTop: 0,
    isKeyboardOpen: false,
  });

  React.useEffect(() => {
    const viewport = window.visualViewport;
    let frame = 0;

    const measure = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const height = viewport?.height ?? window.innerHeight;
        const offsetTop = viewport?.offsetTop ?? 0;
        const isKeyboardOpen = window.innerHeight - height > 120;
        if (window.scrollY !== 0) window.scrollTo(0, 0);
        setState((previous) =>
          previous.height === height &&
          previous.offsetTop === offsetTop &&
          previous.isKeyboardOpen === isKeyboardOpen
            ? previous
            : { height, offsetTop, isKeyboardOpen },
        );
      });
    };

    measure();
    viewport?.addEventListener("resize", measure);
    viewport?.addEventListener("scroll", measure);
    window.addEventListener("orientationchange", measure);

    return () => {
      cancelAnimationFrame(frame);
      viewport?.removeEventListener("resize", measure);
      viewport?.removeEventListener("scroll", measure);
      window.removeEventListener("orientationchange", measure);
    };
  }, []);

  return state;
}
