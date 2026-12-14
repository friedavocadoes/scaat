import { cn } from "@/lib/utils";

/**
 * Solid strip that fills the iOS status-bar area of a header so the
 * translucent PWA blur cannot wash out the content underneath.
 */
export function StatusBarBackdrop({ className }: { className?: string }) {
  return (
    <div
      aria-hidden
      className={cn("pointer-events-none absolute inset-x-0 top-0", className)}
      style={{ height: "env(safe-area-inset-top)" }}
    />
  );
}
