import imageCompression from "browser-image-compression";

export type CompressOptions = {
  maxSizeMB?: number;
  maxWidthOrHeight?: number;
  initialQuality?: number;
};

/**
 * Compresses user media to WebP before it ever reaches Supabase Storage.
 * Defaults (0.2 MB / 1600 px) keep the free 1 GB bucket comfortable; pasted
 * screenshots use 0.4 MB and iOS stickers use 0.15 MB / 512 px.
 */
export async function compressImage(
  file: File,
  options: CompressOptions = {},
): Promise<File> {
  const { maxSizeMB = 0.2, maxWidthOrHeight = 1600, initialQuality = 0.82 } =
    options;
  const compressed = await imageCompression(file, {
    maxSizeMB,
    maxWidthOrHeight,
    useWebWorker: true,
    fileType: "image/webp",
    initialQuality,
  });
  const baseName = file.name.replace(/\.[^.]+$/, "") || "image";
  const type = compressed.type || "image/webp";
  const extension = type === "image/webp" ? "webp" : type.split("/")[1] || "bin";
  return new File([compressed], `${baseName}.${extension}`, { type });
}

export async function getImageAspectRatio(file: File): Promise<number> {
  try {
    const bitmap = await createImageBitmap(file);
    const ratio = bitmap.width / bitmap.height;
    bitmap.close();
    return Number.isFinite(ratio) && ratio > 0 ? ratio : 1;
  } catch {
    return 1;
  }
}
