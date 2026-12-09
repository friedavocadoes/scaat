"use client";

import * as React from "react";
import { LogOut } from "lucide-react";

import { ScaatLogo } from "@/components/ScaatLogo";
import { Button } from "@/components/ui/button";
import { PinInput } from "@/components/ui/pin-input";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { haptics } from "@/lib/haptics";

export function LoginPasscodeScreen({
  username,
  onDone,
  onSignOut,
}: {
  username: string;
  onDone: () => void;
  onSignOut: () => void;
}) {
  const [passcode, setPasscode] = React.useState("");
  const [confirm, setConfirm] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const valid =
    /^\d{6}$/.test(passcode) && passcode === confirm && !busy;

  const save = async () => {
    if (!valid) return;
    haptics.light();
    setBusy(true);
    setError(null);
    try {
      const supabase = getSupabaseBrowserClient();
      const { error: rpcError } = await supabase.rpc(
        "set_my_login_passcode",
        { p_code: passcode },
      );
      if (rpcError) throw rpcError;
      haptics.success();
      onDone();
    } catch (cause) {
      haptics.error();
      setError(
        cause instanceof Error
          ? cause.message
          : "Could not save your passcode.",
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="relative flex min-h-dvh items-center justify-center overflow-x-hidden px-5 py-10">
      <div
        aria-hidden
        className="pointer-events-none absolute left-1/2 top-1/3 h-[400px] w-[560px] -translate-x-1/2 -translate-y-1/2 rounded-full opacity-40 blur-[110px]"
        style={{
          background:
            "radial-gradient(closest-side, rgba(55,151,240,0.35), rgba(124,58,237,0.2), transparent)",
        }}
      />
      <div className="relative z-10 w-full max-w-sm text-center">
        <ScaatLogo size="lg" className="mx-auto" />
        <h1 className="mt-6 text-2xl font-semibold tracking-tight">
          set your passcode
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
          @{username} · first time here. Pick the 6-digit code you&apos;ll use
          to log in next time.
        </p>

        <div className="mt-6 rounded-2xl border border-border bg-[#0D0D10]/90 p-5 shadow-[0_30px_80px_-30px_rgba(0,0,0,0.9)] backdrop-blur">
          <div className="flex justify-center">
            <PinInput
              value={passcode}
              onChange={(value) => {
                setPasscode(value);
                setError(null);
              }}
              disabled={busy}
              autoFocus
              ariaLabel="New passcode"
            />
          </div>
          <div className="mt-3 flex justify-center">
            <PinInput
              value={confirm}
              onChange={(value) => setConfirm(value)}
              disabled={busy}
              ariaLabel="Confirm passcode"
              invalid={confirm.length === 6 && confirm !== passcode}
            />
          </div>
          {confirm.length === 6 && confirm !== passcode ? (
            <p className="mt-2 text-[11px] text-[#ff8a8a]">
              Codes don&apos;t match.
            </p>
          ) : null}
          {error ? (
            <p className="mt-2 text-[11px] text-[#ff8a8a]">{error}</p>
          ) : (
            <p className="mt-3 text-[11px] leading-relaxed text-muted-foreground">
              This is your login code. Your encryption PIN stays separate and
              never leaves your device.
            </p>
          )}
          <Button
            className="mt-5 w-full"
            onClick={() => void save()}
            disabled={!valid}
          >
            {busy ? "Saving…" : "Save passcode"}
          </Button>
        </div>

        <button
          type="button"
          onClick={() => {
            haptics.medium();
            onSignOut();
          }}
          className="mt-4 inline-flex items-center gap-1.5 text-xs text-muted-foreground transition-colors hover:text-foreground"
        >
          <LogOut className="size-3" />
          Use a different account
        </button>
      </div>
    </div>
  );
}
