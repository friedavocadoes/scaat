"use client";

import * as React from "react";
import { KeyRound, Lock, ShieldQuestion } from "lucide-react";

import { BrandMark } from "@/components/brand";
import { UserAvatar } from "@/components/user-avatar";
import { Button } from "@/components/ui/button";
import { PinInput } from "@/components/ui/pin-input";
import { InlineLoader } from "@/components/loader";
import { fetchKeyMaterial } from "@/lib/chat-api";
import { unwrapPrivateKeyWithPin } from "@/lib/crypto";
import { cacheIdentityKey } from "@/lib/idb";
import { canPersistKeys } from "@/lib/secretive";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import type { KeyMaterial, Profile } from "@/lib/types";
import { cn } from "@/lib/utils";
import { haptics } from "@/lib/haptics";

export function PinUnlockScreen({
  profile,
  onUnlocked,
  onSignOut,
}: {
  profile: Profile;
  onUnlocked: (privateKey: CryptoKey) => void;
  onSignOut: () => void;
}) {
  const [material, setMaterial] = React.useState<KeyMaterial | null>(null);
  const [loadingMaterial, setLoadingMaterial] = React.useState(true);
  const [pin, setPin] = React.useState("");
  const [attempt, setAttempt] = React.useState(0);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [shake, setShake] = React.useState(false);
  const busyRef = React.useRef(false);

  React.useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const supabase = getSupabaseBrowserClient();
        const keyMaterial = await fetchKeyMaterial(supabase);
        if (!cancelled) setMaterial(keyMaterial);
      } catch (cause) {
        if (!cancelled)
          setError(
            cause instanceof Error
              ? cause.message
              : "Could not load your encryption key.",
          );
      } finally {
        if (!cancelled) setLoadingMaterial(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  async function unlock(pinValue: string) {
    if (busyRef.current) return;
    if (pinValue.length !== 6) {
      setError("Enter all 6 digits of your PIN.");
      return;
    }
    if (!material?.encrypted_private_key || !material.key_salt) {
      setError("No encrypted key was found for this account.");
      return;
    }
    busyRef.current = true;
    haptics.light();
    setBusy(true);
    setError(null);
    try {
      const privateKey = await unwrapPrivateKeyWithPin(
        material.encrypted_private_key,
        material.key_salt,
        pinValue,
      );
      if (canPersistKeys()) {
        await cacheIdentityKey(profile.id, privateKey).catch(() => undefined);
      }
      haptics.success();
      onUnlocked(privateKey);
    } catch (cause) {
      haptics.error();
      setError(
        cause instanceof Error && cause.message === "Incorrect PIN"
          ? "That PIN didn’t work. Try again."
          : "Could not unlock your key on this device.",
      );
      setPin("");
      setAttempt((value) => value + 1);
      setShake(true);
      setTimeout(() => setShake(false), 450);
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }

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
      <div className="relative z-10 w-full max-w-[380px]">
        <div className="mb-7 flex flex-col items-center text-center">
          <div className="relative mb-4">
            <UserAvatar
              name={profile.display_name}
              username={profile.username}
              src={profile.avatar_url}
              size="xl"
            />
            <span className="absolute -bottom-1 -right-1 flex size-6 items-center justify-center rounded-full border-2 border-black bg-[#121215]">
              <Lock className="size-3 text-[#9ecbff]" />
            </span>
          </div>
          <h1 className="text-xl font-semibold tracking-tight">
            Welcome back, {profile.display_name.split(" ")[0]}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            @{profile.username} · unlock on this device
          </p>
        </div>

        <div className="rounded-2xl border border-border bg-[#0D0D10]/90 p-5 shadow-[0_30px_80px_-30px_rgba(0,0,0,0.9)] backdrop-blur">
          <div className="mb-4 flex items-center gap-2 text-sm">
            <KeyRound className="size-4 text-[#7CC0FF]" />
            Enter your 6-digit PIN
          </div>

          {loadingMaterial ? (
            <div className="flex h-[104px] items-center justify-center text-muted-foreground">
              <InlineLoader />
            </div>
          ) : (
            <div className={cn("flex justify-center", shake && "animate-shake")}>
              <PinInput
                key={attempt}
                value={pin}
                onChange={(value) => {
                  setPin(value);
                  setError(null);
                }}
                disabled={busy || !material}
                autoFocus
                invalid={Boolean(error)}
                onComplete={(value) => void unlock(value)}
              />
            </div>
          )}

          {error ? (
            <p className="mt-3 text-center text-xs text-[#ff8a8a]">{error}</p>
          ) : (
            <p className="mt-3 text-center text-[11px] leading-relaxed text-muted-foreground">
              Your PIN never leaves this device. It unwraps your private key
              locally.
            </p>
          )}

          <Button
            className="mt-5 w-full"
            onClick={() => void unlock(pin)}
            disabled={busy || pin.length !== 6 || !material}
          >
            {busy ? "Unlocking…" : "Unlock messages"}
          </Button>

          <div className="mt-4 flex items-start gap-2 rounded-lg bg-white/[0.03] p-2.5 text-[11px] leading-relaxed text-muted-foreground">
            <ShieldQuestion className="mt-0.5 size-3.5 shrink-0" />
            <span>
              Lost your PIN? Because chats are end-to-end encrypted, nobody can
              recover it for you.
            </span>
          </div>
        </div>

        <div className="mt-5 flex items-center justify-between px-1">
          <button
            type="button"
            onClick={() => {
              haptics.medium();
              onSignOut();
            }}
            className="text-xs text-muted-foreground transition-colors hover:text-foreground"
          >
            Use a different account
          </button>
          <span className="flex items-center gap-1.5 text-[10px] text-white/20">
            <BrandMark className="size-3.5 rounded-[4px]" />
            E2EE
          </span>
        </div>
      </div>
    </div>
  );
}
