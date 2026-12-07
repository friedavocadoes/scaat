"use client";

import * as React from "react";
import { motion } from "framer-motion";
import {
  ArrowRight,
  Ghost,
  Lock,
  MessagesSquare,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { toast } from "sonner";

import { BrandMark, Wordmark } from "@/components/brand";
import { EmojiBurst } from "@/components/landing/emoji-burst";
import { EncryptionBadge } from "@/components/landing/encryption-badge";
import { MockChatPreview } from "@/components/landing/mock-chat-preview";
import { Button } from "@/components/ui/button";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";

function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-4" aria-hidden>
      <path
        fill="#4285F4"
        d="M23.5 12.27c0-.85-.08-1.67-.22-2.45H12v4.63h6.45a5.52 5.52 0 0 1-2.39 3.62v3h3.87c2.26-2.09 3.57-5.17 3.57-8.8Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.96-1.08 7.94-2.92l-3.87-3c-1.08.72-2.45 1.15-4.07 1.15-3.13 0-5.78-2.11-6.73-4.96H1.28v3.1A12 12 0 0 0 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.27 14.27a7.2 7.2 0 0 1 0-4.54v-3.1H1.28a12 12 0 0 0 0 10.74l3.99-3.1Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.77c1.76 0 3.34.6 4.58 1.79l3.44-3.44C17.95 1.19 15.23 0 12 0A12 12 0 0 0 1.28 6.63l3.99 3.1C6.22 6.88 8.87 4.77 12 4.77Z"
      />
    </svg>
  );
}

const FEATURES = [
  {
    title: "E2E Encrypted",
    copy: "256-bit AES so the group chat never leaks",
    icon: ShieldCheck,
    emoji: "🔐",
    glow: "from-[#3797F0]/25 to-[#7C3AED]/10 text-[#9ecbff]",
  },
  {
    title: "Unhinged GCs",
    copy: "custom nicknames, wallpapers & insta-style swipe replies",
    icon: MessagesSquare,
    emoji: "🫠",
    glow: "from-[#7C3AED]/25 to-[#e8408c]/10 text-[#c4b5fd]",
  },
  {
    title: "Zero Trace",
    copy: "unsend shit, hide your @, vanish anytime",
    icon: Ghost,
    emoji: "👻",
    glow: "from-[#e8408c]/20 to-[#3797F0]/10 text-[#f9a8d4]",
  },
] as const;

export function AuthScreen({ error }: { error?: string | null }) {
  const [loading, setLoading] = React.useState(false);
  const [localError, setLocalError] = React.useState<string | null>(null);
  const [matrixMode, setMatrixMode] = React.useState(false);
  const [wiggle, setWiggle] = React.useState(false);
  const [burstSeed, setBurstSeed] = React.useState(0);
  const [secretFound, setSecretFound] = React.useState(false);

  const logoClicks = React.useRef(0);
  const keyBuffer = React.useRef("");
  const matrixTimer = React.useRef<ReturnType<typeof setTimeout> | null>(null);

  React.useEffect(() => {
    return () => {
      if (matrixTimer.current) clearTimeout(matrixTimer.current);
    };
  }, []);

  const fireBurst = React.useCallback(() => {
    setBurstSeed((seed) => seed + 1);
  }, []);

  const handleLogoClick = () => {
    logoClicks.current += 1;
    if (logoClicks.current < 5) return;
    logoClicks.current = 0;
    setMatrixMode(true);
    setWiggle(true);
    toast("bro chill, even the FBI can't crack this 💀");
    if (matrixTimer.current) clearTimeout(matrixTimer.current);
    matrixTimer.current = setTimeout(() => {
      setMatrixMode(false);
      setWiggle(false);
    }, 4500);
  };

  React.useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable)
      ) {
        return;
      }
      if (event.key.length !== 1) return;
      keyBuffer.current = (
        keyBuffer.current + event.key.toLowerCase()
      ).slice(-12);
      if (/(scaat|creep)$/.test(keyBuffer.current)) {
        keyBuffer.current = "";
        setSecretFound(true);
        fireBurst();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [fireBurst]);

  async function signInWithGoogle() {
    setLocalError(null);
    setLoading(true);
    try {
      const supabase = getSupabaseBrowserClient();
      const { error: oauthError } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: `${window.location.origin}/auth/callback`,
          queryParams: { prompt: "select_account" },
        },
      });
      if (oauthError) throw oauthError;
    } catch (cause) {
      setLocalError(
        cause instanceof Error ? cause.message : "Could not start sign-in.",
      );
      setLoading(false);
    }
  }

  const message = localError ?? error;

  const aura = matrixMode
    ? [
        "radial-gradient(closest-side, rgba(34,255,136,0.30), transparent)",
        "radial-gradient(closest-side, rgba(0,255,255,0.22), transparent)",
        "radial-gradient(closest-side, rgba(132,255,0,0.18), transparent)",
      ]
    : [
        "radial-gradient(closest-side, rgba(124,58,237,0.38), transparent)",
        "radial-gradient(closest-side, rgba(55,151,240,0.30), transparent)",
        "radial-gradient(closest-side, rgba(232,64,140,0.18), transparent)",
      ];

  return (
    <div
      className={cn(
        "relative min-h-dvh overflow-x-hidden bg-[#050507]",
        wiggle && "animate-shake",
      )}
    >
      <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
        <motion.div
          animate={{ x: [0, 28, -12, 0], y: [0, -18, 16, 0], scale: [1, 1.08, 0.97, 1] }}
          transition={{ duration: 22, repeat: Infinity, ease: "easeInOut" }}
          className="absolute -top-56 left-[6%] h-[440px] w-[600px] rounded-full opacity-70 blur-[110px]"
          style={{ background: aura[0] }}
        />
        <motion.div
          animate={{ x: [0, -24, 14, 0], y: [0, 20, -10, 0], scale: [1, 0.95, 1.06, 1] }}
          transition={{ duration: 26, repeat: Infinity, ease: "easeInOut" }}
          className="absolute -top-40 right-[0%] h-[420px] w-[520px] rounded-full opacity-60 blur-[120px]"
          style={{ background: aura[1] }}
        />
        <motion.div
          animate={{ x: [0, 18, -16, 0], y: [0, -12, 10, 0] }}
          transition={{ duration: 30, repeat: Infinity, ease: "easeInOut" }}
          className="absolute bottom-[5%] left-[30%] h-[380px] w-[560px] rounded-full opacity-40 blur-[130px]"
          style={{ background: aura[2] }}
        />
        <div
          className="absolute inset-0 opacity-60"
          style={{
            backgroundImage:
              "linear-gradient(to right, rgba(255,255,255,0.045) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.045) 1px, transparent 1px)",
            backgroundSize: "48px 48px",
            maskImage:
              "radial-gradient(ellipse at 50% 0%, black 10%, transparent 70%)",
            WebkitMaskImage:
              "radial-gradient(ellipse at 50% 0%, black 10%, transparent 70%)",
          }}
        />
      </div>

      <header className="relative z-20 mx-auto flex w-full max-w-6xl items-center justify-between px-5 py-5 sm:px-8">
        <button
          type="button"
          onClick={handleLogoClick}
          className="flex items-center gap-2.5 rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-[#3797F0]/60"
          aria-label="Scaat home"
        >
          <BrandMark
            className={cn(
              "size-8 rounded-[10px] transition-shadow duration-500",
              matrixMode &&
                "shadow-[0_0_45px_-8px_rgba(34,255,136,0.85)]",
            )}
          />
          <Wordmark className="text-lg" />
        </button>
        <EncryptionBadge />
      </header>

      <main className="relative z-10">
        <section className="mx-auto grid w-full max-w-6xl gap-12 px-5 pb-14 pt-6 sm:px-8 lg:grid-cols-[1.05fr_0.95fr] lg:items-center lg:gap-8 lg:pt-10">
          <div>
            <motion.span
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#7C3AED]/25 bg-[#7C3AED]/[0.08] px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-[#c4b5fd]"
            >
              🔒 INVITE-ONLY • NO SNITCHES
            </motion.span>

            <motion.h1
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.05 }}
              className="mt-5 text-balance text-[46px] font-semibold leading-[0.94] tracking-[-0.055em] sm:text-6xl lg:text-[76px]"
            >
              g made this for you{" "}
              <span className="text-gradient">creeps.</span>
            </motion.h1>

            <motion.p
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.1 }}
              className="mt-5 max-w-xl text-sm leading-relaxed text-muted-foreground sm:text-[15px]"
            >
              zero zuck. zero read-receipt drama unless you want it. everything
              is end-to-end encrypted on your device before it even touches the
              server, so mind your business.
            </motion.p>

            <motion.div
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.15 }}
              className="mt-7 flex flex-col gap-3 sm:flex-row sm:items-center"
            >
              <Button
                size="lg"
                variant="outline"
                onClick={signInWithGoogle}
                disabled={loading}
                className="group h-12 justify-between gap-3 border-white/10 bg-white/[0.04] px-4 text-[15px] font-medium hover:bg-white/[0.08] sm:min-w-[264px]"
              >
                <span className="flex items-center gap-3">
                  <GoogleIcon />
                  {loading ? "Opening Google…" : "Continue with Google"}
                </span>
                <ArrowRight className="size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
              </Button>
              <span className="text-[11px] text-white/30">
                no passwords. no snitching.
              </span>
            </motion.div>

            {message ? (
              <p className="mt-4 max-w-md rounded-lg border border-[#ff4d4f]/20 bg-[#ff4d4f]/10 px-3 py-2 text-xs leading-relaxed text-[#ff8a8a]">
                {message}
              </p>
            ) : null}

            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.25 }}
              className="mt-8 flex flex-wrap items-center gap-x-4 gap-y-2 text-[10px] uppercase tracking-widest text-white/25"
            >
              <span className="flex items-center gap-1.5">
                <Lock className="size-3" /> e2ee by default
              </span>
              <span className="size-1 rounded-full bg-white/15" />
              <span>invite only</span>
              <span className="size-1 rounded-full bg-white/15" />
              <span className="flex items-center gap-1.5">
                <Sparkles className="size-3" /> built different
              </span>
            </motion.div>
          </div>

          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.12, type: "spring", stiffness: 220, damping: 24 }}
            className="relative mx-auto w-full max-w-md lg:max-w-none"
          >
            <motion.div
              animate={{ y: [0, -8, 0] }}
              transition={{ duration: 6, repeat: Infinity, ease: "easeInOut" }}
              className="absolute -left-4 top-2 z-20 hidden rounded-2xl border border-white/10 bg-white/[0.04] px-3 py-2 backdrop-blur-xl lg:block"
            >
              <p className="text-[9px] uppercase tracking-widest text-white/30">
                maya is typing
              </p>
              <div className="mt-1 flex gap-1">
                {[0, 1, 2].map((index) => (
                  <span
                    key={index}
                    className="size-1 rounded-full bg-[#7CC0FF] animate-typing-dot"
                    style={{ animationDelay: `${index * 140}ms` }}
                  />
                ))}
              </div>
            </motion.div>

            <motion.div
              animate={{ y: [0, 7, 0] }}
              transition={{ duration: 7, repeat: Infinity, ease: "easeInOut" }}
              className="absolute -right-2 bottom-20 z-20 hidden items-center gap-2 rounded-2xl border border-white/10 bg-white/[0.04] px-3 py-2 backdrop-blur-xl lg:flex"
            >
              <span className="text-xs">❤️ 2</span>
              <span className="text-[9px] uppercase tracking-widest text-white/30">
                sealed with AES
              </span>
            </motion.div>

            <MockChatPreview />
          </motion.div>
        </section>

        <section className="mx-auto w-full max-w-6xl px-5 pb-16 sm:px-8">
          <div className="mb-3 flex items-center justify-between text-[10px] uppercase tracking-widest text-white/25">
            <span>why creeps stay</span>
            <span className="hidden sm:inline">hover the cards</span>
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            {FEATURES.map((feature, index) => (
              <motion.div
                key={feature.title}
                whileHover={{ y: -5, rotate: index === 1 ? -0.4 : 0.3 }}
                whileTap={{ scale: 0.985 }}
                transition={{ type: "spring", stiffness: 320, damping: 22 }}
                className="group relative overflow-hidden rounded-2xl border border-border bg-white/[0.02] p-5 backdrop-blur transition-colors hover:border-white/[0.12]"
              >
                <div
                  className={cn(
                    "mb-4 flex size-9 items-center justify-center rounded-xl bg-gradient-to-br",
                    feature.glow,
                  )}
                >
                  <feature.icon className="size-4" />
                </div>
                <h2 className="text-sm font-semibold">{feature.title}</h2>
                <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                  {feature.copy}
                </p>
                <span className="pointer-events-none absolute -bottom-6 -right-3 text-5xl opacity-0 blur-sm transition-all duration-300 group-hover:bottom-1 group-hover:opacity-10 group-hover:blur-0">
                  {feature.emoji}
                </span>
              </motion.div>
            ))}
          </div>
        </section>
      </main>

      <footer className="relative z-10 mx-auto flex w-full max-w-6xl flex-col items-center justify-between gap-2 border-t border-white/[0.04] px-5 py-6 text-[10px] text-white/25 sm:flex-row sm:px-8">
        <span className="flex items-center gap-1.5">
          <BrandMark className="size-3.5 rounded-[4px]" />
          Scaat · invite-only · E2EE
        </span>
        <span className="flex items-center gap-3">
          <span>built for the group chat</span>
          {secretFound ? (
            <motion.span
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              className="text-amber-200/70"
            >
              cooked up by @creator
            </motion.span>
          ) : null}
        </span>
      </footer>

      {burstSeed > 0 ? <EmojiBurst key={burstSeed} seed={burstSeed} /> : null}
    </div>
  );
}
