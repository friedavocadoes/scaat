export type WallpaperPreset = {
  id: string;
  name: string;
  background: string;
};

/**
 * Eight curated, dark, Instagram-inspired mesh gradients. Stored in
 * conversations.wallpaper_url as `gradient:<id>` so they stay portable.
 */
export const WALLPAPER_PRESETS: WallpaperPreset[] = [
  {
    id: "midnight",
    name: "Midnight",
    background:
      "radial-gradient(120% 90% at 12% 0%, rgba(124,58,237,0.34) 0%, transparent 55%), radial-gradient(100% 80% at 100% 100%, rgba(55,151,240,0.22) 0%, transparent 60%), #060608",
  },
  {
    id: "neon-dusk",
    name: "Neon Dusk",
    background:
      "radial-gradient(90% 80% at 90% 8%, rgba(232,64,140,0.26) 0%, transparent 55%), radial-gradient(110% 90% at 0% 100%, rgba(124,58,237,0.32) 0%, transparent 60%), #08060a",
  },
  {
    id: "deep-ocean",
    name: "Deep Ocean",
    background:
      "radial-gradient(100% 90% at 8% 10%, rgba(14,165,233,0.28) 0%, transparent 55%), radial-gradient(110% 100% at 100% 90%, rgba(16,185,129,0.16) 0%, transparent 60%), #04070a",
  },
  {
    id: "ember",
    name: "Ember",
    background:
      "radial-gradient(90% 80% at 100% 0%, rgba(249,115,22,0.22) 0%, transparent 55%), radial-gradient(100% 90% at 0% 100%, rgba(225,29,72,0.18) 0%, transparent 60%), #0a0604",
  },
  {
    id: "violet-haze",
    name: "Violet Haze",
    background:
      "radial-gradient(100% 100% at 50% 0%, rgba(139,92,246,0.30) 0%, transparent 60%), radial-gradient(80% 80% at 80% 100%, rgba(99,102,241,0.18) 0%, transparent 60%), #07060b",
  },
  {
    id: "forest",
    name: "Forest",
    background:
      "radial-gradient(100% 90% at 20% 0%, rgba(34,197,94,0.18) 0%, transparent 55%), radial-gradient(110% 100% at 100% 100%, rgba(20,184,166,0.16) 0%, transparent 60%), #040806",
  },
  {
    id: "rose-noir",
    name: "Rose Noir",
    background:
      "radial-gradient(100% 90% at 0% 0%, rgba(244,63,94,0.20) 0%, transparent 55%), radial-gradient(90% 90% at 100% 100%, rgba(168,85,247,0.20) 0%, transparent 60%), #090508",
  },
  {
    id: "graphite",
    name: "Graphite",
    background:
      "radial-gradient(100% 100% at 30% 0%, rgba(148,163,184,0.14) 0%, transparent 55%), radial-gradient(100% 100% at 100% 100%, rgba(100,116,139,0.12) 0%, transparent 60%), #070708",
  },
];

export function getWallpaperBackground(value: string | null | undefined) {
  if (!value) return undefined;
  if (value.startsWith("gradient:")) {
    const id = value.slice("gradient:".length);
    return WALLPAPER_PRESETS.find((preset) => preset.id === id)?.background;
  }
  try {
    const url = new URL(value);
    if (url.protocol !== "http:" && url.protocol !== "https:") return undefined;
    const href = url.href.replace(/["\\]/g, (char) => encodeURIComponent(char));
    return `url("${href}") center / cover no-repeat`;
  } catch {
    return undefined;
  }
}
