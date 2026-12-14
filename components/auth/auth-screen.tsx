"use client";

import * as React from "react";
import Link from "next/link";
import { Lock } from "lucide-react";

import { ScaatLogo } from "@/components/ScaatLogo";
import { Wordmark } from "@/components/brand";
import { InstallApp } from "@/components/pwa/install-app";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { haptics } from "@/lib/haptics";
import { isSecretiveMode, markOauthPending } from "@/lib/secretive";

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
    haptics.light();
    setLocalError(null);
    setLoading(true);
    try {
      const supabase = getSupabaseBrowserClient();
      const secretive = isSecretiveMode();
      if (secretive) markOauthPending();
      const { error: oauthError } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: secretive
            ? `${window.location.origin}/auth/callback?mode=secretive`
            : `${window.location.origin}/auth/callback`,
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
    <div className="relative flex min-h-dvh flex-col overflow-x-hidden bg-[#060608]">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 h-[440px]"
        style={{
          background:
            "radial-gradient(55% 100% at 50% 0%, rgba(124,58,237,0.16) 0%, rgba(55,151,240,0.06) 42%, transparent 72%)",
        }}
      />

      <header className="relative z-10 flex items-center justify-between px-5 pb-5 pt-[max(1.25rem,env(safe-area-inset-top))] sm:px-8">
        <div className="flex items-center gap-2.5">
          <ScaatLogo size="sm" />
          <Wordmark className="text-lg" />
        </div>
        <span className="flex items-center gap-1.5 rounded-full border border-white/[0.08] bg-white/[0.03] px-3 py-1.5 text-[10px] font-medium text-zinc-400 backdrop-blur">
          <Lock className="size-3 text-emerald-400/80" />
          End-to-end encrypted
        </span>
      </header>

      <main className="relative z-10 flex flex-1 flex-col items-center justify-center px-5 pb-24 pt-8 text-center">
        <ScaatLogo size="lg" />

        <h1 className="mt-8 text-4xl font-semibold leading-[1.05] tracking-[-0.04em] text-balance sm:text-5xl">
          g made this for u creeps.
        </h1>
        <p className="mt-3 text-sm text-zinc-500">
          anti zuck propoganda type shi.
        </p>

        <button
          type="button"
          onClick={signInWithGoogle}
          disabled={loading}
          className="mt-8 flex h-11 items-center justify-center gap-2.5 rounded-full bg-white px-6 text-sm font-medium text-black transition-colors hover:bg-zinc-200 disabled:cursor-not-allowed disabled:opacity-60"
        >
          <GoogleIcon />
          {loading ? "Opening Google…" : "Continue with Google"}
        </button>

        {message ? (
          <p className="mt-3 max-w-xs text-xs leading-relaxed text-[#ff8a8a]">
            {message}
          </p>
        ) : null}

        <Link
          href="/login"
          onClick={() => haptics.light()}
          className="mt-3 text-[11px] text-zinc-500 underline-offset-2 transition-colors hover:text-zinc-300 hover:underline"
        >
          or sign in with a username + code
        </Link>

        <p className="mt-5 max-w-xs text-xs text-zinc-500 text-center leading-relaxed">
          request access, send me a mail, nah i dont check emails text me on
          instagram lol{" "}
          <a
            href="https://instagram.com/seav3n"
            target="_blank"
            rel="noopener noreferrer"
            className="underline underline-offset-2 transition-colors hover:text-zinc-300"
          >
            instagram.com/seav3n
          </a>
        </p>

        <div className="mt-6 flex justify-center">
          <InstallApp />
        </div>
      </main>
    </div>
  );
}
