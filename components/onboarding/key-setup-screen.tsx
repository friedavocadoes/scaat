"use client";

import * as React from "react";
import { LogOut, Lock, ShieldCheck } from "lucide-react";

import { ScaatLogo } from "@/components/ScaatLogo";
import { Button } from "@/components/ui/button";
import { PinInput } from "@/components/ui/pin-input";
import {
  fetchProfile,
  updateProfileKeys,
} from "@/lib/chat-api";
import {
  exportPublicKeyJwk,
  generateIdentityKeyPair,
  hardenPrivateKey,
  wrapPrivateKeyWithPin,
} from "@/lib/crypto";
import { haptics } from "@/lib/haptics";
import { cacheIdentityKey } from "@/lib/idb";
import { canPersistKeys } from "@/lib/secretive";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import type { Profile } from "@/lib/types";

export function KeySetupScreen({
  profile,
  onComplete,
  onSignOut,
}: {
  profile: Profile;
  onComplete: (profile: Profile, privateKey: CryptoKey) => void;
  onSignOut: () => void;
}) {
  const [pin, setPin] = React.useState("");
  const [confirmPin, setConfirmPin] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const pinsMatch = pin.length === 6 && pin === confirmPin;
  const canSubmit = pinsMatch && !busy;

  const submit = async () => {
    if (!canSubmit) return;
    haptics.light();
    setBusy(true);
    setError(null);
    try {
      const supabase = getSupabaseBrowserClient();
      const keyPair = await generateIdentityKeyPair();
      const publicKeyJwk = await exportPublicKeyJwk(keyPair.publicKey);
      const { encryptedPrivateKey, salt } = await wrapPrivateKeyWithPin(
        keyPair.privateKey,
        pin,
      );
      const hardenedKey = await hardenPrivateKey(keyPair.privateKey);

      await updateProfileKeys(supabase, profile.id, {
        public_key: publicKeyJwk,
        encrypted_private_key: encryptedPrivateKey,
        key_salt: salt,
      });

      if (canPersistKeys()) {
        await cacheIdentityKey(profile.id, hardenedKey).catch(() => undefined);
      }

      const updated = await fetchProfile(supabase, profile.id);
      haptics.success();
      onComplete(
        updated ?? {
          ...profile,
          public_key: publicKeyJwk,
        },
        hardenedKey,
      );
    } catch (cause) {
      haptics.error();
      setError(
        cause instanceof Error
          ? cause.message
          : "Could not set up encryption.",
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
          you&apos;re in. lock it down.
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
          @{profile.username} · set the 6-digit PIN that encrypts your private
          key on this device.
        </p>

        <div className="mt-6 rounded-2xl border border-border bg-[#0D0D10]/90 p-5 shadow-[0_30px_80px_-30px_rgba(0,0,0,0.9)] backdrop-blur">
          <div className="mb-3 flex items-center justify-center gap-2 text-xs font-medium">
            <Lock className="size-3.5 text-[#7CC0FF]" />
            Your recovery PIN
          </div>
          <div className="flex justify-center">
            <PinInput
              value={pin}
              onChange={(value) => {
                setPin(value);
                setError(null);
              }}
              disabled={busy}
              autoFocus
              ariaLabel="New encryption PIN"
            />
          </div>
          <div className="mt-3 flex justify-center">
            <PinInput
              value={confirmPin}
              onChange={setConfirmPin}
              disabled={busy}
              ariaLabel="Confirm encryption PIN"
              invalid={confirmPin.length === 6 && !pinsMatch}
            />
          </div>

          {error ? (
            <p className="mt-3 text-[11px] leading-relaxed text-[#ff8a8a]">
              {error}
            </p>
          ) : (
            <p className="mt-3 flex items-start justify-center gap-1.5 text-[11px] leading-relaxed text-muted-foreground">
              <ShieldCheck className="mt-0.5 size-3 shrink-0" />
              Never leaves this device. Nobody can recover it for you.
            </p>
          )}

          <Button
            className="mt-5 w-full"
            onClick={() => void submit()}
            disabled={!canSubmit}
          >
            {busy ? "Securing…" : "Secure my chats"}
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
          Sign out
        </button>
      </div>
    </div>
  );
}
