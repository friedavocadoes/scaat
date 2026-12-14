"use client";

import * as React from "react";
import { Camera, Loader2 } from "lucide-react";
import { toast } from "sonner";

import { useChat } from "@/components/chat/chat-provider";
import { UserAvatar } from "@/components/user-avatar";
import { Button } from "@/components/ui/button";
import { PushSettings } from "@/components/pwa/push-settings";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  fetchProfile,
  updateProfile,
  uploadCompressedImage,
} from "@/lib/chat-api";
import type { Profile } from "@/lib/types";
import { cn } from "@/lib/utils";
import { haptics } from "@/lib/haptics";

const USERNAME_PATTERN = /^[a-z0-9._]{3,30}$/;

export function ProfileDialog({
  open,
  onOpenChange,
  onUpdated,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onUpdated: (profile: Profile) => void;
}) {
  const { me, supabase } = useChat();
  const [displayName, setDisplayName] = React.useState(me.display_name);
  const [username, setUsername] = React.useState(me.username);
  const [avatarFile, setAvatarFile] = React.useState<File | null>(null);
  const [avatarPreview, setAvatarPreview] = React.useState<string | null>(null);
  const [isHidden, setIsHidden] = React.useState(me.is_hidden);
  const [notificationsEnabled, setNotificationsEnabled] = React.useState(
    me.notifications_enabled,
  );
  const [notificationsBusy, setNotificationsBusy] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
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
  const canSave =
    displayName.trim().length > 0 && usernameValid && !busy;

  const toggleNotifications = async () => {
    if (notificationsBusy) return;
    const next = !notificationsEnabled;
    haptics.light();
    setNotificationsEnabled(next);
    setNotificationsBusy(true);
    try {
      await updateProfile(supabase, me.id, { notifications_enabled: next });
      haptics.success();
      onUpdated({ ...me, notifications_enabled: next });
    } catch (cause) {
      setNotificationsEnabled(!next);
      haptics.error();
      toast.error(
        cause instanceof Error
          ? cause.message
          : "Could not update notifications.",
      );
    } finally {
      setNotificationsBusy(false);
    }
  };

  const handleSave = async () => {
    if (!canSave) return;
    setBusy(true);
    setError(null);
    try {
      let avatarUrl = me.avatar_url;
      if (avatarFile) {
        avatarUrl = await uploadCompressedImage(
          supabase,
          "avatars",
          `${me.id}/avatar-${Date.now()}.webp`,
          avatarFile,
        );
      }
      await updateProfile(supabase, me.id, {
        display_name: displayName.trim(),
        username,
        avatar_url: avatarUrl,
        is_hidden: isHidden,
      });
      const profile = await fetchProfile(supabase, me.id);
      if (profile) onUpdated(profile);
      haptics.success();
      toast.success("Profile updated");
      onOpenChange(false);
    } catch (cause) {
      haptics.error();
      const message =
        cause instanceof Error ? cause.message : "Could not save profile.";
      setError(
        /duplicate key|unique/i.test(message)
          ? "That username is already taken."
          : message,
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>Edit profile</DialogTitle>
          <DialogDescription>
            Your global name, handle, and photo. Per-chat nicknames live in chat
            details.
          </DialogDescription>
        </DialogHeader>

        <div className="flex justify-center">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="group relative rounded-full outline-none ring-offset-4 ring-offset-[#101013] focus-visible:ring-2 focus-visible:ring-[#3797F0]/60"
            aria-label="Change profile photo"
          >
            <UserAvatar
              name={displayName}
              src={avatarPreview ?? me.avatar_url}
              size="xl"
            />
            <span className="absolute bottom-0 right-0 flex size-6 items-center justify-center rounded-full border-2 border-[#101013] bg-[#262629] text-white">
              <Camera className="size-3" />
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

        <div className="space-y-3">
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-muted-foreground">
              Display name
            </span>
            <Input
              value={displayName}
              onChange={(event) => setDisplayName(event.target.value)}
              maxLength={50}
              autoFocus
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
                onChange={(event) =>
                  setUsername(
                    event.target.value
                      .toLowerCase()
                      .replace(/\s+/g, "")
                      .replace(/[^a-z0-9._]/g, "")
                      .slice(0, 30),
                  )
                }
                className="pl-8"
              />
            </div>
            {!usernameValid ? (
              <span className="text-[11px] text-[#ff8a8a]">
                3–30 characters: lowercase letters, numbers, dots or
                underscores.
              </span>
            ) : null}
          </label>

          <div className="flex items-start justify-between gap-3 rounded-xl border border-border bg-black/30 p-3">
            <div className="min-w-0">
              <p className="text-xs font-medium">Hide account from search</p>
              <p className="mt-0.5 text-[11px] leading-relaxed text-muted-foreground">
                When on, nobody sees you in the directory unless they type your
                exact @username.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={isHidden}
              aria-label="Stealth mode"
              onClick={() => {
                haptics.light();
                setIsHidden((value) => !value);
              }}
              className={cn(
                "relative mt-0.5 h-5 w-9 shrink-0 rounded-full transition-colors",
                isHidden ? "bg-[#3797F0]" : "bg-white/10",
              )}
            >
              <span
                className={cn(
                  "absolute top-0.5 size-4 rounded-full bg-white transition-transform",
                  isHidden ? "translate-x-[18px]" : "translate-x-0.5",
                )}
              />
            </button>
          </div>

          <div className="flex items-start justify-between gap-3 rounded-xl border border-border bg-black/30 p-3">
            <div className="min-w-0">
              <p className="text-xs font-medium">Notifications</p>
              <p className="mt-0.5 text-[11px] leading-relaxed text-muted-foreground">
                Master switch for lock-screen pushes on every device.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={notificationsEnabled}
              aria-label="Notifications"
              disabled={notificationsBusy}
              onClick={() => void toggleNotifications()}
              className={cn(
                "relative mt-0.5 h-5 w-9 shrink-0 rounded-full transition-colors",
                notificationsEnabled ? "bg-[#3797F0]" : "bg-white/10",
              )}
            >
              <span
                className={cn(
                  "absolute top-0.5 size-4 rounded-full bg-white transition-transform",
                  notificationsEnabled
                    ? "translate-x-[18px]"
                    : "translate-x-0.5",
                )}
              />
            </button>
          </div>

          <PushSettings />
        </div>

        {error ? (
          <p className="rounded-lg border border-[#ff4d4f]/20 bg-[#ff4d4f]/10 px-3 py-2 text-xs text-[#ff8a8a]">
            {error}
          </p>
        ) : null}

        <DialogFooter>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => onOpenChange(false)}
          >
            Cancel
          </Button>
          <Button
            size="sm"
            onClick={() => void handleSave()}
            disabled={!canSave}
          >
            {busy ? <Loader2 className="size-3 animate-spin" /> : null}
            Save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
