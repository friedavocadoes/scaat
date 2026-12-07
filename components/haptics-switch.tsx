"use client";

import * as React from "react";

/**
 * Hidden iOS switch used by the haptics engine. iOS Safari only exposes the
 * Taptic Engine when a `<input type="checkbox" switch>` is toggled inside a
 * user gesture, so lib/haptics.ts flips this element's checked state.
 */
export function HapticsSwitch() {
  const attach = React.useCallback((element: HTMLInputElement | null) => {
    element?.setAttribute("switch", "");
  }, []);

  return (
    <input
      ref={attach}
      id="scaat-haptics-switch"
      type="checkbox"
      aria-hidden
      tabIndex={-1}
      onChange={() => undefined}
      className="pointer-events-none fixed -left-24 top-0 size-px opacity-0"
    />
  );
}
