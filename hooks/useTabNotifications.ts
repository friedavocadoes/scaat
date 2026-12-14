"use client";

import * as React from "react";

function isDisguised() {
  if (typeof window === "undefined") return false;
  try {
    if (sessionStorage.getItem("scaat_secretive_mode") === "1") return true;
  } catch {
    /* ignore */
  }
  return window.location.pathname.startsWith("/markets");
}

function paintFavicon(link: HTMLLinkElement, unread: number, baseHref: string) {
  const canvas = document.createElement("canvas");
  canvas.width = 64;
  canvas.height = 64;
  const context = canvas.getContext("2d");
  if (!context) return;

  const paintDot = () => {
    context.beginPath();
    context.arc(49, 15, 13, 0, Math.PI * 2);
    context.fillStyle = "#ff3b30";
    context.fill();
    context.lineWidth = 4;
    context.strokeStyle = "#000000";
    context.stroke();
  };

  const image = new Image();
  let settled = false;
  const finish = (loaded: HTMLImageElement | null) => {
    if (settled) return;
    settled = true;
    if (loaded) {
      try {
        context.drawImage(loaded, 0, 0, 64, 64);
      } catch {
        loaded = null;
      }
    }
    if (!loaded) {
      context.fillStyle = "#060608";
      context.beginPath();
      context.arc(32, 32, 30, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = "#3797F0";
      context.font = "bold 38px -apple-system, BlinkMacSystemFont, sans-serif";
      context.textAlign = "center";
      context.textBaseline = "middle";
      context.fillText("S", 32, 35);
    }
    if (unread > 0) paintDot();
    link.type = "image/png";
    link.href = canvas.toDataURL("image/png");
  };

  image.onload = () => finish(image);
  image.onerror = () => finish(null);
  image.src = baseHref;
}

/**
 * Instagram-style tab indicator: unread count in the title, alternating while
 * hidden, plus a red-dot favicon. Disabled in Secretive Mode / on /markets.
 */
export function useTabNotifications(unreadCount: number) {
  const visible = React.useSyncExternalStore(
    (onChange) => {
      document.addEventListener("visibilitychange", onChange);
      return () => document.removeEventListener("visibilitychange", onChange);
    },
    () => document.visibilityState === "visible",
    () => true,
  );

  const originalHref = React.useRef<string | null>(null);
  const originalType = React.useRef<string | null>(null);

  React.useEffect(() => {
    if (isDisguised()) {
      document.title = "Stocks";
      return;
    }
    if (unreadCount <= 0) {
      document.title = "Scaat";
      return;
    }
    if (visible) {
      document.title = `(${unreadCount}) Scaat`;
      return;
    }

    let showNew = true;
    const tick = () => {
      document.title = showNew
        ? `(${unreadCount}) New message`
        : `(${unreadCount}) Scaat`;
      showNew = !showNew;
    };
    tick();
    const interval = setInterval(tick, 2000);
    return () => clearInterval(interval);
  }, [unreadCount, visible]);

  React.useEffect(() => {
    if (isDisguised()) return;
    const link = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
    if (!link) return;
    if (originalHref.current === null) {
      originalHref.current = link.href;
      originalType.current = link.getAttribute("type");
    }
    if (unreadCount <= 0) {
      link.href = originalHref.current;
      if (originalType.current) link.type = originalType.current;
      else link.removeAttribute("type");
      return;
    }
    paintFavicon(link, unreadCount, originalHref.current);
  }, [unreadCount]);

  React.useEffect(() => {
    return () => {
      const link = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
      if (link && originalHref.current) {
        link.href = originalHref.current;
        if (originalType.current) link.type = originalType.current;
        else link.removeAttribute("type");
      }
    };
  }, []);
}
