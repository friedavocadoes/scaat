"use client";

import * as React from "react";
import { animate, motion, useMotionValue, useTransform } from "framer-motion";
import { Loader2 } from "lucide-react";

import { haptics } from "@/lib/haptics";
import { cn } from "@/lib/utils";

const THRESHOLD = 56;

export function PullToRefresh({
  onRefresh,
  children,
  className,
}: {
  onRefresh: () => Promise<void>;
  children: React.ReactNode;
  className?: string;
}) {
  const scrollRef = React.useRef<HTMLDivElement>(null);
  const pullY = useMotionValue(0);
  const indicatorOpacity = useTransform(pullY, [0, 24, THRESHOLD], [0, 0.5, 1]);
  const indicatorScale = useTransform(pullY, [0, THRESHOLD], [0.7, 1]);
  const [refreshing, setRefreshing] = React.useState(false);
  const refreshingRef = React.useRef(false);
  const startY = React.useRef<number | null>(null);
  const startX = React.useRef(0);
  const pulling = React.useRef(false);
  const armed = React.useRef(false);

  const triggerRefresh = React.useCallback(async () => {
    if (refreshingRef.current) return;
    refreshingRef.current = true;
    setRefreshing(true);
    haptics.light();
    animate(pullY, THRESHOLD, { duration: 0.15 });

    const startedAt = Date.now();
    try {
      await onRefresh();
    } catch {
      /* keep the UI calm; the provider already surfaces its own errors */
    } finally {
      const elapsed = Date.now() - startedAt;
      if (elapsed < 350) {
        await new Promise((resolve) => setTimeout(resolve, 350 - elapsed));
      }
      haptics.success();
      animate(pullY, 0, { type: "spring", stiffness: 420, damping: 32 });
      setRefreshing(false);
      refreshingRef.current = false;
    }
  }, [onRefresh, pullY]);

  React.useEffect(() => {
    const element = scrollRef.current;
    if (!element) return;

    const onStart = (event: TouchEvent) => {
      if (refreshingRef.current) return;
      if (element.scrollTop > 0) return;
      const touch = event.touches[0];
      if (!touch) return;
      startY.current = touch.clientY;
      startX.current = touch.clientX;
      pulling.current = true;
      armed.current = false;
    };

    const onMove = (event: TouchEvent) => {
      if (!pulling.current || startY.current === null) return;
      const touch = event.touches[0];
      if (!touch) return;
      const deltaY = touch.clientY - startY.current;
      const deltaX = touch.clientX - startX.current;

      if (deltaY <= 0 || Math.abs(deltaY) <= Math.abs(deltaX)) return;
      if (element.scrollTop > 0) {
        pulling.current = false;
        pullY.set(0);
        return;
      }

      const resisted = Math.min(deltaY * 0.45, 84);
      pullY.set(resisted);
      if (!armed.current && resisted >= THRESHOLD) {
        armed.current = true;
        haptics.light();
      }
      if (event.cancelable) event.preventDefault();
    };

    const onEnd = () => {
      if (!pulling.current) return;
      pulling.current = false;
      if (pullY.get() >= THRESHOLD) {
        void triggerRefresh();
      } else {
        animate(pullY, 0, { type: "spring", stiffness: 420, damping: 32 });
      }
    };

    element.addEventListener("touchstart", onStart, { passive: true });
    element.addEventListener("touchmove", onMove, { passive: false });
    element.addEventListener("touchend", onEnd);
    element.addEventListener("touchcancel", onEnd);
    return () => {
      element.removeEventListener("touchstart", onStart);
      element.removeEventListener("touchmove", onMove);
      element.removeEventListener("touchend", onEnd);
      element.removeEventListener("touchcancel", onEnd);
    };
  }, [pullY, triggerRefresh]);

  return (
    <div className="relative min-h-0 flex-1">
      <div className="pointer-events-none absolute inset-x-0 top-2 z-10 flex justify-center">
        <motion.div
          style={{ opacity: indicatorOpacity, scale: indicatorScale }}
          className="flex size-8 items-center justify-center rounded-full border border-border bg-[#1C1C1E] shadow-lg"
        >
          <Loader2
            className={cn(
              "size-4 text-muted-foreground",
              refreshing && "animate-spin",
            )}
          />
        </motion.div>
      </div>

      <div
        ref={scrollRef}
        className={cn(
          "h-full overflow-y-auto overscroll-contain scrollbar-thin",
          className,
        )}
      >
        <motion.div style={{ y: pullY }}>{children}</motion.div>
      </div>
    </div>
  );
}
