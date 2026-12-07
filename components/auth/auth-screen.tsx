"use client";

import * as React from "react";
import { ArrowRight, Lock, MessagesSquare, ShieldCheck, Sparkles } from "lucide-react";

import { BrandMark, Wordmark } from "@/components/brand";
import { Button } from "@/components/ui/button";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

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

export function AuthScreen({ error }: { error?: string | null }) {
  const [loading, setLoading] = React.useState(false);
  const [localError, setLocalError] = React.useState<string | null>(null);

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

  return (
    <div className="relative flex min-h-dvh flex-col overflow-x-hidden bg-background">
      <div
        aria-hidden
        className="pointer-events-none absolute -top-40 left-1/2 h-[520px] w-[820px] -translate-x-1/2 rounded-full opacity-60 blur-[120px]"
        style={{
          background:
            "radial-gradient(closest-side, rgba(124,58,237,0.35), rgba(55,151,240,0.18), transparent)",
        }}
      />
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 bottom-0 h-px bg-gradient-to-r from-transparent via-border to-transparent"
      />

      <header className="relative z-10 flex items-center justify-between px-5 py-5 sm:px-8">
        <div className="flex items-center gap-2.5">
          <BrandMark className="size-8 rounded-[10px]" />
          <Wordmark className="text-lg" />
        </div>
        <span className="flex items-center gap-1.5 rounded-full border border-border bg-white/[0.02] px-3 py-1.5 text-[11px] text-muted-foreground">
          <Lock className="size-3" />
          End-to-end encrypted
        </span>
      </header>

      <main className="relative z-10 flex flex-1 items-center justify-center px-5 py-10">
        <div className="w-full max-w-[400px]">
          <div className="mb-8 flex flex-col items-center text-center sm:mb-10">
            <div className="relative mb-6">
              <div className="absolute inset-0 -z-10 scale-150 rounded-full bg-[#7C3AED]/20 blur-3xl" />
              <div className="rounded-[28px] border border-white/[0.08] bg-white/[0.03] p-3 shadow-2xl backdrop-blur">
                <BrandMark className="size-20 rounded-[22px]" />
              </div>
            </div>
            <h1 className="text-[32px] font-semibold leading-tight tracking-[-0.04em] text-balance">
              Your people.
              <br />
              <span className="text-gradient">Your words only.</span>
            </h1>
            <p className="mt-4 max-w-[320px] text-sm leading-relaxed text-muted-foreground">
              A private, invite-only space for the conversations that matter.
              Messages are encrypted on your device before they ever leave it.
            </p>
          </div>

          <div className="rounded-2xl border border-border bg-[#0D0D10]/80 p-5 shadow-[0_30px_80px_-30px_rgba(0,0,0,0.9)] backdrop-blur-xl">
            <Button
              size="lg"
              variant="outline"
              className="h-12 w-full justify-between bg-white/[0.03] px-4 text-[15px] font-medium hover:bg-white/[0.07]"
              onClick={signInWithGoogle}
              disabled={loading}
            >
              <span className="flex items-center gap-3">
                <GoogleIcon />
                {loading ? "Opening Google…" : "Continue with Google"}
              </span>
              <ArrowRight className="size-4 text-muted-foreground" />
            </Button>

            {message ? (
              <p className="mt-3 rounded-lg border border-[#ff4d4f]/20 bg-[#ff4d4f]/10 px-3 py-2 text-xs leading-relaxed text-[#ff8a8a]">
                {message}
              </p>
            ) : null}

            <div className="mt-4 flex items-center justify-center gap-1.5 text-[11px] text-muted-foreground">
              <ShieldCheck className="size-3.5 text-emerald-400/80" />
              Invite-only · No passwords · E2EE
            </div>
          </div>

          <div className="mt-8 grid grid-cols-3 gap-2 text-center">
            {[
              { icon: Lock, label: "Encrypted\nmessages" },
              { icon: MessagesSquare, label: "DMs &\ngroups" },
              { icon: Sparkles, label: "GIFs, emoji\n& stickers" },
            ].map(({ icon: Icon, label }) => (
              <div
                key={label}
                className="rounded-xl border border-border/70 bg-white/[0.015] px-2 py-3"
              >
                <Icon className="mx-auto mb-2 size-4 text-muted-foreground" />
                <p className="whitespace-pre-line text-[10px] leading-tight text-muted-foreground">
                  {label}
                </p>
              </div>
            ))}
          </div>
        </div>
      </main>

      <footer className="relative z-10 px-5 py-6 text-center text-[11px] text-white/25 sm:px-8">
        By continuing you agree to keep this space kind. Access is limited to
        invited emails.
      </footer>
    </div>
  );
}
