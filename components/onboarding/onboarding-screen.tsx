"use client";

import * as React from "react";
import { motion } from "framer-motion";
import { Camera, Loader2, Lock, Sparkles, UserRound } from "lucide-react";

import { BrandMark } from "@/components/brand";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { UserAvatar } from "@/components/user-avatar";
import {
  fetchProfile,
  insertProfile,
  uploadCompressedImage,
} from "@/lib/chat-api";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import type { Profile } from "@/lib/types";
import { cn } from "@/lib/utils";
import { haptics } from "@/lib/haptics";

const USERNAME_PATTERN = /^[a-z0-9._]{3,30}$/;

export function OnboardingScreen({
  userId,
  email,
  reservedUsername,
  onComplete,
  onSignOut,
}: {
  userId: string;
  email: string;
  reservedUsername?: string | null;
  onComplete: (profile: Profile) => void;
  onSignOut: () => void;
}) {
  const [avatarFile, setAvatarFile] = React.useState<File | null>(null);
  const [avatarPreview, setAvatarPreview] = React.useState<string | null>(null);
  const [username, setUsername] = React.useState(reservedUsername ?? "");
  const [displayName, setDisplayName] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [status, setStatus] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const fileInputRef = React.useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    return () => {
      if (avatarPreview) URL.revokeObjectURL(avatarPreview);
    };
  }, [avatarPreview]);

  const selectAvatar = (file: File | null) => {
    setAvatarFile(file);
    setAvatarPreview(file ? URL.createObjectURL(file) : null);
  };

  const usernameValid = USERNAME_PATTERN.test(username);
  const canSubmit =
    usernameValid && displayName.trim().length > 0 && !busy;

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!canSubmit) return;
    setError(null);
    setBusy(true);
    try {
      const supabase = getSupabaseBrowserClient();

      let avatarUrl: string | null = null;
      if (avatarFile) {
        setStatus("Uploading your photo…");
        avatarUrl = await uploadCompressedImage(
          supabase,
          "avatars",
          `${userId}/avatar-${Date.now()}.webp`,
          avatarFile,
        );
      }

      setStatus("Saving your identity…");
      await insertProfile(supabase, {
        id: userId,
        email,
        username,
        display_name: displayName.trim(),
        avatar_url: avatarUrl,
      });

      const profile = await fetchProfile(supabase, userId);
      if (!profile) throw new Error("Profile was created but could not be loaded.");
      haptics.success();
      onComplete(profile);
    } catch (cause) {
      haptics.error();
      const message =
        cause instanceof Error ? cause.message : "Setup failed. Try again.";
      setError(
        /duplicate key|unique/i.test(message)
          ? "That username is already taken. Pick another one."
          : message,
      );
    } finally {
      setBusy(false);
      setStatus(null);
    }
  }

  return (
    <div className="relative flex min-h-dvh items-start justify-center overflow-y-auto px-5 py-8 sm:items-center sm:py-12">
      <div
        aria-hidden
        className="pointer-events-none absolute left-1/2 top-24 h-[420px] w-[680px] -translate-x-1/2 rounded-full opacity-40 blur-[120px]"
        style={{
          background:
            "radial-gradient(closest-side, rgba(124,58,237,0.35), rgba(55,151,240,0.16), transparent)",
        }}
      />
      <motion.div
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ type: "spring", stiffness: 260, damping: 26 }}
        className="relative z-10 w-full max-w-[440px]"
      >
        <div className="mb-6 flex flex-col items-center text-center">
          <BrandMark className="mb-4 size-12 rounded-2xl" />
          <h1 className="text-2xl font-semibold tracking-tight">
            Who&apos;s requesting access?
          </h1>
          <p className="mt-1.5 max-w-[330px] text-sm leading-relaxed text-muted-foreground">
            Pick your handle and name. New accounts are private by default and
            wait for @creator&apos;s approval.
          </p>
        </div>

        <form
          onSubmit={handleSubmit}
          className="rounded-2xl border border-border bg-[#0D0D10]/90 p-5 shadow-[0_30px_90px_-30px_rgba(0,0,0,0.95)] backdrop-blur sm:p-6"
        >
          <div className="mb-6 flex justify-center">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="group relative rounded-full outline-none ring-offset-4 ring-offset-[#0D0D10] focus-visible:ring-2 focus-visible:ring-[#3797F0]/60"
              aria-label="Upload a profile photo"
            >
              <UserAvatar
                name={displayName || "New user"}
                src={avatarPreview}
                size="2xl"
                className="transition-opacity group-hover:opacity-80"
              />
              <span className="absolute bottom-1 right-1 flex size-7 items-center justify-center rounded-full border-2 border-[#0D0D10] bg-gradient-to-br from-[#3797F0] to-[#7C3AED] text-white shadow-lg">
                <Camera className="size-3.5" />
              </span>
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(event) => {
                haptics.light();
                selectAvatar(event.target.files?.[0] ?? null);
                event.target.value = "";
              }}
            />
          </div>

          <div className="space-y-4">
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-muted-foreground">
                Display name
              </span>
              <Input
                value={displayName}
                onChange={(event) => setDisplayName(event.target.value)}
                placeholder="How your friends see you"
                maxLength={50}
                autoComplete="name"
              />
            </label>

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
                  onChange={(event) => {
                    if (reservedUsername) return;
                    setUsername(
                      event.target.value
                        .toLowerCase()
                        .replace(/\s+/g, "")
                        .replace(/[^a-z0-9._]/g, "")
                        .slice(0, 30),
                    );
                  }}
                  readOnly={Boolean(reservedUsername)}
                  placeholder="yourhandle"
                  className={cn("pl-8", reservedUsername && "opacity-80")}
                  autoComplete="username"
                  autoCapitalize="none"
                  spellCheck={false}
                />
              </div>
              {reservedUsername ? (
                <span className="flex items-center gap-1 text-[11px] text-muted-foreground">
                  <Lock className="size-3" />
                  Reserved for you by the creator.
                </span>
              ) : null}
              {username && !usernameValid ? (
                <span className="text-[11px] text-[#ff8a8a]">
                  3–30 characters: lowercase letters, numbers, dots or
                  underscores.
                </span>
              ) : null}
            </label>

            <div className="rounded-xl border border-border/80 bg-black/30 p-3 text-[11px] leading-relaxed text-muted-foreground">
              <Lock className="mb-1 size-3.5 text-[#7CC0FF]" />
              Your chats stay end-to-end encrypted. You&apos;ll set your
              encryption PIN right after approval.
            </div>
          </div>

          {error ? (
            <p className="mt-4 rounded-lg border border-[#ff4d4f]/20 bg-[#ff4d4f]/10 px-3 py-2 text-xs leading-relaxed text-[#ff8a8a]">
              {error}
            </p>
          ) : null}

          <Button type="submit" className="mt-5 w-full" disabled={!canSubmit}>
            {busy ? (
              <>
                <Loader2 className="size-4 animate-spin" />
                {status ?? "Saving…"}
              </>
            ) : (
              <>
                <Sparkles className="size-4" />
                Request access
              </>
            )}
          </Button>

          <div className="mt-4 flex items-center justify-between gap-3 text-[11px] text-muted-foreground">
            <span className="flex min-w-0 items-center gap-1.5">
              <UserRound className="size-3 shrink-0" />
              <span className="truncate">
                Signed in as{" "}
                {reservedUsername ? `@${reservedUsername}` : email}
              </span>
            </span>
            <button
              type="button"
              onClick={() => {
                haptics.medium();
                onSignOut();
              }}
              className="shrink-0 transition-colors hover:text-foreground"
            >
              Sign out
            </button>
          </div>
        </form>
      </motion.div>
    </div>
  );
}
