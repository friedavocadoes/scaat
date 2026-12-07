type HapticKind = "light" | "medium" | "success" | "notification";

const VIBRATION_PATTERNS: Record<HapticKind, number | number[]> = {
  light: 10,
  medium: 20,
  success: [10, 40, 10],
  notification: [15, 30, 15],
};

/** iOS Safari in any browser engine that is still WebKit under the hood. */
export function isIosWebkit() {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent;
  const isIos =
    /iPad|iPhone|iPod/.test(ua) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const isWebKit =
    /WebKit/.test(ua) && !/CriOS|FxiOS|EdgiOS|OPiOS/.test(ua);
  return isIos && isWebKit;
}

/**
 * iOS Safari ignores navigator.vibrate(). Toggling a hidden
 * <input type="checkbox" switch> inside a user gesture can drive the Taptic
 * Engine on iOS 17.4+. The element is mounted by <HapticsSwitch />.
 */
function pulseIosSwitch() {
  if (typeof document === "undefined") return;
  const element = document.getElementById(
    "scaat-haptics-switch",
  ) as HTMLInputElement | null;
  if (!element) return;
  element.checked = !element.checked;
}

function fire(kind: HapticKind) {
  if (typeof window === "undefined") return;
  if (isIosWebkit()) {
    pulseIosSwitch();
    return;
  }
  try {
    navigator.vibrate?.(VIBRATION_PATTERNS[kind]);
  } catch {
    // Haptics are a progressive enhancement.
  }
}

export const haptics = {
  light: () => fire("light"),
  medium: () => fire("medium"),
  success: () => fire("success"),
  notification: () => fire("notification"),
};
