"use client";

import * as React from "react";
import { Camera, Loader2, Users, X } from "lucide-react";

import { useChat } from "@/components/chat/chat-provider";
import { UserSearch } from "@/components/chat/user-search";
import { UserAvatar } from "@/components/user-avatar";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { uploadCompressedImage } from "@/lib/chat-api";
import type { PublicProfile } from "@/lib/types";
import { cn } from "@/lib/utils";
import { haptics } from "@/lib/haptics";

export function NewChatDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const {
    createDm,
    createGroup,
    openConversation,
    me,
    supabase,
  } = useChat();

  const [mode, setMode] = React.useState<"direct" | "group">("direct");
  const [selected, setSelected] = React.useState<PublicProfile[]>([]);
  const [groupName, setGroupName] = React.useState("");
  const [avatarFile, setAvatarFile] = React.useState<File | null>(null);
  const [avatarPreview, setAvatarPreview] = React.useState<string | null>(null);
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

  const selectedIds = React.useMemo(
    () => new Set(selected.map((profile) => profile.id)),
    [selected],
  );

  const toggle = (profile: PublicProfile) => {
    setError(null);
    if (mode === "direct") {
      setSelected((current) =>
        current[0]?.id === profile.id ? [] : [profile],
      );
    } else {
      setSelected((current) =>
        current.some((item) => item.id === profile.id)
          ? current.filter((item) => item.id !== profile.id)
          : [...current, profile],
      );
    }
  };

  const canCreate =
    mode === "direct"
      ? selected.length === 1
      : selected.length >= 1 && groupName.trim().length > 0;

  const handleCreate = async () => {
    if (!canCreate || busy) return;
    setBusy(true);
    setError(null);
    try {
      if (mode === "direct") {
        const id = await createDm(selected[0]!);
        openConversation(id);
      } else {
        let avatarUrl: string | null = null;
        if (avatarFile) {
          avatarUrl = await uploadCompressedImage(
            supabase,
            "avatars",
            `${me.id}/group-${Date.now()}.webp`,
            avatarFile,
          );
        }
        const id = await createGroup(
          selected,
          groupName.trim(),
          avatarUrl,
        );
        openConversation(id);
      }
      onOpenChange(false);
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Could not create the chat.",
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>New message</DialogTitle>
          <DialogDescription>
            Only invited members appear here. Everything is encrypted before it
            leaves your device.
          </DialogDescription>
        </DialogHeader>

        <div className="flex rounded-xl border border-border bg-black/30 p-1">
          {(
            [
              { id: "direct", label: "Direct" },
              { id: "group", label: "Group" },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                haptics.light();
                setMode(tab.id);
                setSelected([]);
                setError(null);
              }}
              className={cn(
                "flex-1 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors",
                mode === tab.id
                  ? "bg-white/[0.08] text-foreground"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {mode === "group" ? (
          <div className="space-y-3">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="group relative rounded-full outline-none focus-visible:ring-2 focus-visible:ring-[#3797F0]/60"
                aria-label="Group photo"
              >
                <UserAvatar
                  name={groupName || "New group"}
                  src={avatarPreview}
                  size="lg"
                />
                <span className="absolute bottom-0 right-0 flex size-5 items-center justify-center rounded-full border-2 border-[#101013] bg-[#262629] text-white">
                  <Camera className="size-2.5" />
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
              <Input
                value={groupName}
                onChange={(event) => setGroupName(event.target.value)}
                placeholder="Group name"
                maxLength={50}
                className="flex-1"
              />
            </div>

            {selected.length > 0 ? (
              <div className="flex flex-wrap gap-1.5">
                {selected.map((profile) => (
                  <span
                    key={profile.id}
                    className="flex items-center gap-1 rounded-full bg-white/[0.06] py-0.5 pl-1 pr-1.5 text-[11px]"
                  >
                    <UserAvatar
                      name={profile.display_name}
                      src={profile.avatar_url}
                      size="xs"
                      className="size-4"
                    />
                    {profile.display_name.split(" ")[0]}
                    <button
                      type="button"
                      onClick={() => toggle(profile)}
                      className="rounded-full p-0.5 hover:bg-white/10"
                      aria-label={`Remove ${profile.display_name}`}
                    >
                      <X className="size-2.5" />
                    </button>
                  </span>
                ))}
              </div>
            ) : null}
          </div>
        ) : null}

        <UserSearch
          selectedIds={selectedIds}
          onToggle={toggle}
          multiple={mode === "group"}
          autoFocus
        />

        {error ? (
          <p className="rounded-lg border border-[#ff4d4f]/20 bg-[#ff4d4f]/10 px-3 py-2 text-xs text-[#ff8a8a]">
            {error}
          </p>
        ) : null}

        <div className="flex items-center justify-between gap-2">
          <p className="flex items-center gap-1 text-[10px] text-muted-foreground">
            <Users className="size-3" />
            {selected.length === 0
              ? "Select someone"
              : `${selected.length} selected`}
          </p>
          <Button
            onClick={() => void handleCreate()}
            disabled={!canCreate || busy}
            size="sm"
          >
            {busy ? <Loader2 className="size-3.5 animate-spin" /> : null}
            {mode === "direct" ? "Start chat" : "Create group"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
