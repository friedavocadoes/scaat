import { haptic, type HapticInput } from "vibration";

export type HapticName =
  | "selection"
  | "light"
  | "medium"
  | "heavy"
  | "success"
  | "warning"
  | "error"
  | "notification";

const HAPTIC_PRESETS: Record<HapticName, HapticInput> = {
  selection: "selection",
  light: "light",
  medium: "medium",
  heavy: "heavy",
  success: "success",
  warning: "warning",
  error: "error",
  notification: "nudge",
};

function play(name: HapticName): boolean {
  if (typeof window === "undefined") return false;
  try {
    return haptic(HAPTIC_PRESETS[name]);
  } catch {
    return false;
  }
}

/**
 * Unified haptic vocabulary. `vibration` handles Android's Vibration API and
 * the iOS Safari switch/relay workaround (including iOS 26.5+), where haptics
 * must originate inside a real tap handler.
 */
export const haptics = {
  selection: () => play("selection"),
  light: () => play("light"),
  medium: () => play("medium"),
  heavy: () => play("heavy"),
  success: () => play("success"),
  warning: () => play("warning"),
  error: () => play("error"),
  notification: () => play("notification"),
};
