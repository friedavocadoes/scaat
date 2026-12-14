"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Download, Share, Smartphone, TrendingUp } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { haptics } from "@/lib/haptics";
import { isIosDevice, useIsStandalone, type BeforeInstallPromptEvent } from "@/lib/pwa";
import { cn } from "@/lib/utils";

export function InstallApp({
  variant = "default",
}: {
  variant?: "default" | "ghost";
}) {
  const router = useRouter();
  const installed = useIsStandalone();
  const [deferred, setDeferred] =
    React.useState<BeforeInstallPromptEvent | null>(null);
  const [open, setOpen] = React.useState(false);
  const [guide, setGuide] = React.useState<"ios" | "generic" | null>(null);

  React.useEffect(() => {
    const onPrompt = (event: Event) => {
      event.preventDefault();
      setDeferred(event as BeforeInstallPromptEvent);
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    return () => window.removeEventListener("beforeinstallprompt", onPrompt);
  }, []);

  if (installed) return null;

  const installNormal = async () => {
    haptics.light();
    if (!deferred) {
      setGuide(isIosDevice() ? "ios" : "generic");
      return;
    }
    await deferred.prompt();
    const choice = await deferred.userChoice;
    setDeferred(null);
    if (choice.outcome === "accepted") {
      setOpen(false);
      toast.success("Installing Scaat…");
    }
  };

  const installStocks = () => {
    haptics.light();
    setOpen(false);
    router.push("/markets?install=1");
  };

  return (
    <>
      <button
        type="button"
        onClick={() => {
          haptics.light();
          setGuide(null);
          setOpen(true);
        }}
        className={cn(
          variant === "ghost"
            ? "inline-flex items-center gap-1.5 rounded-full px-2 py-1 text-[10px] text-white/30 transition-colors hover:text-white/60"
            : "inline-flex items-center gap-1.5 rounded-full border border-white/[0.08] bg-white/[0.03] px-3 py-1.5 text-[11px] text-zinc-400 transition-colors hover:border-white/15 hover:text-zinc-200",
        )}
      >
        <Download className="size-3" />
        Install App
      </button>

      <Dialog
        open={open}
        onOpenChange={(value) => {
          setOpen(value);
          if (!value) setGuide(null);
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>
              {guide ? "Add to Home Screen" : "Install Scaat"}
            </DialogTitle>
            <DialogDescription>
              {guide
                ? "Two taps and it lives on your Home Screen like a real app."
                : "Pick the icon you want on your Home Screen."}
            </DialogDescription>
          </DialogHeader>

          {guide ? (
            <div className="rounded-xl border border-border bg-black/30 p-4 text-sm leading-relaxed text-muted-foreground">
              {guide === "ios" ? (
                <ol className="space-y-2">
                  <li className="flex items-center gap-2">
                    <span className="flex size-6 items-center justify-center rounded-full bg-white/[0.06] text-[10px] text-foreground">
                      1
                    </span>
                    Tap <Share className="size-3.5 text-foreground" /> Share
                  </li>
                  <li className="flex items-center gap-2">
                    <span className="flex size-6 items-center justify-center rounded-full bg-white/[0.06] text-[10px] text-foreground">
                      2
                    </span>
                    Choose Add to Home Screen
                  </li>
                </ol>
              ) : (
                <p className="flex items-center gap-2">
                  <Smartphone className="size-4" />
                  Open your browser menu and choose “Install app” or “Add to
                  Home screen”.
                </p>
              )}
            </div>
          ) : (
            <div className="grid gap-2">
              <button
                type="button"
                onClick={() => void installNormal()}
                className="flex items-center gap-3 rounded-xl border border-border bg-white/[0.02] p-3 text-left transition-colors hover:border-white/15 hover:bg-white/[0.05]"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/icons/scaat-192.png"
                  alt=""
                  className="size-11 rounded-xl"
                />
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold">Normal Mode</span>
                  <span className="block text-[11px] text-muted-foreground">
                    Scaat · the main character app
                  </span>
                </span>
              </button>

              <button
                type="button"
                onClick={installStocks}
                className="flex items-center gap-3 rounded-xl border border-border bg-white/[0.02] p-3 text-left transition-colors hover:border-white/15 hover:bg-white/[0.05]"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/icons/stocks-192.png"
                  alt=""
                  className="size-11 rounded-xl"
                />
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-1.5 text-sm font-semibold">
                    Secretive Mode
                    <TrendingUp className="size-3.5 text-emerald-400" />
                  </span>
                  <span className="block text-[11px] text-muted-foreground">
                    Stocks · a quiet little market app
                  </span>
                </span>
              </button>
            </div>
          )}

          {!guide ? (
            <p className="text-center text-[10px] leading-relaxed text-white/25">
              iOS needs Share → Add to Home Screen. Android and desktop use the
              native install prompt.
            </p>
          ) : (
            <Button
              size="sm"
              variant="secondary"
              onClick={() => setGuide(null)}
            >
              Back
            </Button>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
