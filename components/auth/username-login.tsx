"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, KeyRound, Loader2 } from "lucide-react";

import { ScaatLogo } from "@/components/ScaatLogo";
import { Wordmark } from "@/components/brand";
import { LoginPasscodeScreen } from "@/components/auth/login-passcode-screen";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PinInput } from "@/components/ui/pin-input";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { haptics } from "@/lib/haptics";

const USERNAME_PATTERN = /^[a-z0-9._]{3,30}$/;

export function UsernameLogin() {
  const router = useRouter();
  const [username, setUsername] = React.useState("");
  const [code, setCode] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [pendingUsername, setPendingUsername] = React.useState<string | null>(
    null,
  );

  const usernameValid = USERNAME_PATTERN.test(username);

  if (pendingUsername) {
    return (
      <LoginPasscodeScreen
        username={pendingUsername}
        onDone={() => router.push("/")}
        onSignOut={() => {
          void getSupabaseBrowserClient()
            .auth.signOut()
            .then(() => {
              setPendingUsername(null);
              setBusy(false);
            });
        }}
      />
    );
  }

  const submit = async (event?: React.FormEvent) => {
    event?.preventDefault();
    if (!usernameValid || busy) return;
    haptics.light();
    setBusy(true);
    setError(null);
    try {
      const response = await fetch("/api/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, code }),
      });
      const json = (await response.json()) as {
        tokenHash?: string;
        firstTime?: boolean;
        error?: string;
      };
      if (!response.ok || !json.tokenHash) {
        throw new Error(json.error ?? "Could not sign you in.");
      }
      const supabase = getSupabaseBrowserClient();
      const { error: verifyError } = await supabase.auth.verifyOtp({
        token_hash: json.tokenHash,
        type: "magiclink",
      });
      if (verifyError) throw verifyError;
      if (json.firstTime) {
        haptics.success();
        setPendingUsername(username);
      } else {
        haptics.success();
        router.push("/");
      }
    } catch (cause) {
      haptics.error();
      setError(
        cause instanceof Error ? cause.message : "Could not sign you in.",
      );
      setBusy(false);
    }
  };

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
        <Link href="/" className="flex items-center gap-2.5">
          <ScaatLogo size="sm" />
          <Wordmark className="text-lg" />
        </Link>
        <span className="flex items-center gap-1.5 rounded-full border border-white/[0.08] bg-white/[0.03] px-3 py-1.5 text-[10px] font-medium text-zinc-400">
          <KeyRound className="size-3 text-[#7CC0FF]" />
          username login
        </span>
      </header>

      <main className="relative z-10 flex flex-1 items-center justify-center px-5 pb-20 pt-4">
        <form
          onSubmit={submit}
          className="w-full max-w-sm rounded-2xl border border-border bg-[#0D0D10]/90 p-6 text-center shadow-[0_30px_80px_-30px_rgba(0,0,0,0.9)] backdrop-blur"
        >
          <h1 className="text-2xl font-semibold tracking-tight">
            no email? no problem.
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
            Slide in with your @ and a 6-digit code.
          </p>

          <div className="mt-6 space-y-4 text-left">
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-muted-foreground">
                Username
              </span>
              <div className="relative">
                <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">
                  @
                </span>
                <Input
                  value={username}
                  onChange={(event) =>
                    setUsername(
                      event.target.value
                        .toLowerCase()
                        .replace(/^@/, "")
                        .replace(/\s+/g, "")
                        .replace(/[^a-z0-9._]/g, "")
                        .slice(0, 30),
                    )
                  }
                  placeholder="yourhandle"
                  className="pl-8"
                  autoFocus
                  autoComplete="username"
                  autoCapitalize="none"
                  spellCheck={false}
                />
              </div>
            </label>

            <div className="space-y-2">
              <span className="text-xs font-medium text-muted-foreground">
                6-digit code
              </span>
              <div className="flex justify-center">
                <PinInput
                  value={code}
                  onChange={setCode}
                  disabled={busy}
                  ariaLabel="Login code"
                />
              </div>
              <p className="text-center text-[11px] leading-relaxed text-muted-foreground">
                first time? any code works, even blank. you&apos;ll set a real
                passcode next.
              </p>
            </div>
          </div>

          {error ? (
            <p className="mt-4 rounded-lg border border-[#ff4d4f]/20 bg-[#ff4d4f]/10 px-3 py-2 text-xs leading-relaxed text-[#ff8a8a]">
              {error}
            </p>
          ) : null}

          <Button
            type="submit"
            className="mt-5 w-full"
            disabled={!usernameValid || busy}
          >
            {busy ? (
              <>
                <Loader2 className="size-4 animate-spin" />
                Opening…
              </>
            ) : (
              "Continue"
            )}
          </Button>

          <Link
            href="/"
            onClick={() => haptics.light()}
            className="mt-5 inline-flex items-center gap-1.5 text-[11px] text-zinc-500 transition-colors hover:text-zinc-300"
          >
            <ArrowLeft className="size-3" />
            use Google instead
          </Link>
        </form>
      </main>
    </div>
  );
}
