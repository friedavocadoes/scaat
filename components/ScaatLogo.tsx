"use client";

import * as React from "react";

import { cn } from "@/lib/utils";

type ScaatLogoSize = "sm" | "md" | "lg";

const SIZE_CLASSES: Record<ScaatLogoSize, string> = {
  sm: "size-7",
  md: "size-10",
  lg: "size-24",
};

type LogoStatus = "loading" | "transparent" | "opaque" | "fallback";

function FallbackMark({
  className,
  gradientId,
}: {
  className?: string;
  gradientId: string;
}) {
  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden
      className={cn("size-full", className)}
    >
      <defs>
        <linearGradient
          id={gradientId}
          x1="10"
          y1="8"
          x2="54"
          y2="56"
          gradientUnits="userSpaceOnUse"
        >
          <stop stopColor="#3797F0" />
          <stop offset="1" stopColor="#7C3AED" />
        </linearGradient>
      </defs>
      <path
        d="M46 18H28a8 8 0 0 0 0 16h8a8 8 0 0 1 0 16H18"
        stroke={`url(#${gradientId})`}
        strokeWidth="7"
        strokeLinecap="round"
      />
      <circle cx="47.5" cy="13.5" r="3" fill={`url(#${gradientId})`} />
    </svg>
  );
}

/**
 * Loads /logo.png and decides how to frame it:
 * - transparent PNG  -> shown as-is, object-contain, no frame
 * - opaque PNG       -> circular PFP frame, object-cover
 * - missing/broken   -> geometric SVG fallback
 */
export function ScaatLogo({
  size = "md",
  className,
}: {
  size?: ScaatLogoSize;
  className?: string;
}) {
  const [status, setStatus] = React.useState<LogoStatus>("loading");
  const imageRef = React.useRef<HTMLImageElement>(null);
  const gradientId = `scaat-${React.useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;

  const inspect = React.useCallback((image: HTMLImageElement) => {
    try {
      const canvas = document.createElement("canvas");
      canvas.width = 64;
      canvas.height = 64;
      const context = canvas.getContext("2d", { willReadFrequently: true });
      if (!context) {
        setStatus("transparent");
        return;
      }
      context.drawImage(image, 0, 0, 64, 64);
      const { data } = context.getImageData(0, 0, 64, 64);
      let hasTransparency = false;
      for (let index = 3; index < data.length; index += 4) {
        if (data[index] < 250) {
          hasTransparency = true;
          break;
        }
      }
      setStatus(hasTransparency ? "transparent" : "opaque");
    } catch {
      // Never crop a logo we couldn't inspect.
      setStatus("transparent");
    }
  }, []);

  // The image may have completed before hydration attached onLoad/onError.
  React.useEffect(() => {
    if (status !== "loading") return;
    const image = imageRef.current;
    if (!image || !image.complete) return;
    const timer = setTimeout(() => {
      if (image.naturalWidth === 0) setStatus("fallback");
      else inspect(image);
    }, 0);
    return () => clearTimeout(timer);
  }, [status, inspect]);

  const handleLoad = (event: React.SyntheticEvent<HTMLImageElement>) => {
    inspect(event.currentTarget);
  };

  if (status === "fallback") {
    return (
      <span
        className={cn(
          "inline-flex shrink-0 items-center justify-center",
          SIZE_CLASSES[size],
          className,
        )}
      >
        <FallbackMark gradientId={gradientId} />
      </span>
    );
  }

  const opaque = status === "opaque";

  return (
    <span
      className={cn(
        "relative inline-flex shrink-0 items-center justify-center",
        SIZE_CLASSES[size],
        opaque &&
          "overflow-hidden rounded-full border border-white/15 ring-1 ring-white/10",
        className,
      )}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        ref={imageRef}
        src="/logo.png"
        alt="Scaat"
        draggable={false}
        onLoad={handleLoad}
        onError={() => setStatus("fallback")}
        className={cn(
          "h-full w-full",
          opaque ? "object-cover" : "object-contain",
          status === "loading" && "opacity-0",
        )}
      />
      {status === "loading" ? (
        <FallbackMark
          gradientId={gradientId}
          className="absolute inset-0 opacity-60"
        />
      ) : null}
    </span>
  );
}
