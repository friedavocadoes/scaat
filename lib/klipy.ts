import type { MediaItem } from "@/lib/types";

type KlipyFile = {
  url?: string;
  width?: number;
  height?: number;
  size?: number;
};

type KlipyFormat = {
  url?: string;
  dims?: [number, number];
  preview?: string;
};

export type KlipyItem = {
  id?: string | number;
  slug?: string;
  title?: string;
  type?: string;
  file?: Record<string, Record<string, KlipyFile>>;
  media_formats?: Record<string, KlipyFormat>;
  blur_preview?: string;
};

function withProtocol(url: string | undefined): string | null {
  if (!url) return null;
  if (url.startsWith("http://") || url.startsWith("https://")) return url;
  return `https://${url.replace(/^\/+/, "")}`;
}

/**
 * KLIPY's v1 response nests media as file.<size>.<format>.{url,width,height}.
 * The Tenor-compatibility layer uses media_formats instead; support both.
 */
export function normalizeKlipyItem(
  item: KlipyItem,
  kind: "gif" | "sticker",
  index: number,
): MediaItem | null {
  const sizes = ["md", "sm", "hd", "xs"];
  const formats =
    kind === "sticker" ? ["png", "webp", "gif"] : ["gif", "webp", "png"];
  let url: string | null = null;
  let preview: string | null = null;
  let width = 200;
  let height = 200;

  if (item.file) {
    for (const size of sizes) {
      const group = item.file[size];
      if (!group) continue;
      for (const format of formats) {
        const file = group[format];
        if (file?.url) {
          url = withProtocol(file.url);
          width = file.width ?? width;
          height = file.height ?? height;
          break;
        }
      }
      if (url) {
        // A WebP variant makes a much lighter grid preview than the full GIF.
        const webp = group.webp ?? group.png;
        preview = withProtocol(webp?.url) ?? url;
        break;
      }
    }
  }

  if (!url && item.media_formats) {
    const keys =
      kind === "sticker"
        ? ["png_transparent", "webp", "gif"]
        : ["gif", "mediumgif", "tinygif", "webp"];
    for (const key of keys) {
      const format = item.media_formats[key];
      if (format?.url) {
        url = withProtocol(format.url);
        const dims = format.dims;
        if (dims && dims[0] && dims[1]) {
          width = dims[0];
          height = dims[1];
        }
        preview = withProtocol(format.preview) ?? url;
        break;
      }
    }
  }

  if (!url) return null;

  return {
    id: String(item.id ?? item.slug ?? `${kind}-${index}-${url}`),
    url,
    previewUrl: preview ?? url,
    width,
    height,
    title: item.title ?? (kind === "sticker" ? "Sticker" : "GIF"),
    kind,
  };
}

export function normalizeKlipyResponse(
  json: unknown,
  kind: "gif" | "sticker",
): { items: MediaItem[]; hasNext: boolean } {
  const root = (json ?? {}) as {
    data?: KlipyItem[];
    results?: KlipyItem[];
    has_next?: boolean;
    hasNext?: boolean;
  };
  const raw = Array.isArray(root.data)
    ? root.data
    : Array.isArray(root.results)
      ? root.results
      : [];
  const items = raw
    .map((item, index) => normalizeKlipyItem(item, kind, index))
    .filter((item): item is MediaItem => Boolean(item));
  return { items, hasNext: Boolean(root.has_next ?? root.hasNext) };
}
