"use client";

import * as React from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Camera,
  ImagePlus,
  Loader2,
  LogOut,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  X,
} from "lucide-react";
import { toast } from "sonner";

import { useChat } from "@/components/chat/chat-provider";
import { UserSearch } from "@/components/chat/user-search";
import { UserAvatar } from "@/components/user-avatar";
import { StatusBarBackdrop } from "@/components/status-bar-backdrop";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { decryptMessageRow, uploadCompressedImage } from "@/lib/chat-api";
import {
  conversationTitle,
  memberName,
  otherMembers,
} from "@/lib/chat-utils";
import type {
  ChatMessage,
  ConversationMember,
  MessageRow,
  PublicProfile,
} from "@/lib/types";
import { WALLPAPER_PRESETS } from "@/lib/wallpapers";
import { cn } from "@/lib/utils";
import { haptics } from "@/lib/haptics";

export function DetailsDrawer({
  open,
  onClose,
  onOpenSearch,
}: {
  open: boolean;
  onClose: () => void;
  onOpenSearch: () => void;
}) {
  const {
    activeConversation,
    me,
    onlineUserIds,
    updateNickname,
    setWallpaper,
    updateGroupInfo,
    addMembers,
    leaveChat,
    muteConversation,
    revealMessage,
    supabase,
  } = useChat();

  const [nicknameTarget, setNicknameTarget] =
    React.useState<ConversationMember | null>(null);
  const [nicknameValue, setNicknameValue] = React.useState("");
  const [nicknameBusy, setNicknameBusy] = React.useState(false);

  const [addOpen, setAddOpen] = React.useState(false);
  const [pendingMembers, setPendingMembers] = React.useState<PublicProfile[]>([]);
  const [addBusy, setAddBusy] = React.useState(false);

  const [groupNameBusy, setGroupNameBusy] = React.useState(false);
  const [avatarBusy, setAvatarBusy] = React.useState(false);
  const [wallpaperBusy, setWallpaperBusy] = React.useState<string | null>(null);
  const [leaveOpen, setLeaveOpen] = React.useState(false);
  const [leaveBusy, setLeaveBusy] = React.useState(false);

  const [mediaItems, setMediaItems] = React.useState<
    Array<{ message: ChatMessage; url: string }>
  >([]);
  const [mediaLoading, setMediaLoading] = React.useState(false);
  const [selectedMedia, setSelectedMedia] = React.useState<
    { message: ChatMessage; url: string } | null
  >(null);

  const wallpaperInputRef = React.useRef<HTMLInputElement>(null);
  const groupAvatarInputRef = React.useRef<HTMLInputElement>(null);
  const groupNameInputRef = React.useRef<HTMLInputElement>(null);

  const handleClose = () => {
    haptics.light();
    setNicknameTarget(null);
    setAddOpen(false);
    setLeaveOpen(false);
    onClose();
  };

  React.useEffect(() => {
    if (!open || !activeConversation) return;
    const conversationId = activeConversation.id;
    const roomKey = activeConversation.roomKey;
    let cancelled = false;

    const load = async () => {
      setMediaLoading(true);
      try {
        const { data, error } = await supabase
          .from("messages")
          .select("*")
          .eq("conversation_id", conversationId)
          .eq("type", "image")
          .eq("is_unsent", false)
          .eq("is_view_once", false)
          .eq("is_expired", false)
          .order("created_at", { ascending: false })
          .limit(60);
        if (error) throw new Error(error.message);
        const rows = (data ?? []) as MessageRow[];
        const decrypted = await Promise.all(
          rows.map((row) => decryptMessageRow(row, roomKey)),
        );
        if (cancelled) return;
        setMediaItems(
          decrypted
            .filter((message) => message.payload?.mediaUrl)
            .map((message) => ({
              message,
              url: message.payload!.mediaUrl!,
            })),
        );
      } catch {
        if (!cancelled) setMediaItems([]);
      } finally {
        if (!cancelled) setMediaLoading(false);
      }
    };

    const timer = setTimeout(() => void load(), 0);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, activeConversation?.id, activeConversation?.roomKey, supabase]);

  if (!activeConversation) return null;

  const title = conversationTitle(activeConversation, me.id);
  const online = activeConversation.members.some(
    (member) => member.user_id !== me.id && onlineUserIds.has(member.user_id),
  );
  const myMember = activeConversation.members.find(
    (member) => member.user_id === me.id,
  );

  const openNickname = (member: ConversationMember) => {
    setNicknameTarget(member);
    setNicknameValue(member.nickname ?? "");
  };

  const saveNickname = async (clear = false) => {
    if (!nicknameTarget || nicknameBusy) return;
    setNicknameBusy(true);
    try {
      await updateNickname(
        nicknameTarget.user_id,
        clear ? null : nicknameValue.trim() || null,
      );
      setNicknameTarget(null);
      toast.success(clear ? "Nickname cleared" : "Nickname saved");
    } catch (cause) {
      toast.error(
        cause instanceof Error ? cause.message : "Could not update nickname.",
      );
    } finally {
      setNicknameBusy(false);
    }
  };

  const chooseWallpaper = async (value: string | null, busyKey: string) => {
    setWallpaperBusy(busyKey);
    try {
      await setWallpaper(value);
      toast.success("Chat theme updated");
    } catch (cause) {
      toast.error(
        cause instanceof Error ? cause.message : "Could not update wallpaper.",
      );
    } finally {
      setWallpaperBusy(null);
    }
  };

  const uploadWallpaper = async (file: File) => {
    setWallpaperBusy("upload");
    try {
      const url = await uploadCompressedImage(
        supabase,
        "chat-wallpapers",
        `${me.id}/wallpaper-${activeConversation.id}-${Date.now()}.webp`,
        file,
      );
      await chooseWallpaper(url, "upload-after");
    } catch (cause) {
      toast.error(
        cause instanceof Error ? cause.message : "Could not upload wallpaper.",
      );
      setWallpaperBusy(null);
    }
  };

  const uploadGroupAvatar = async (file: File) => {
    setAvatarBusy(true);
    try {
      const url = await uploadCompressedImage(
        supabase,
        "avatars",
        `${me.id}/group-${activeConversation.id}-${Date.now()}.webp`,
        file,
      );
      await updateGroupInfo({ group_avatar: url });
      toast.success("Group photo updated");
    } catch (cause) {
      toast.error(
        cause instanceof Error ? cause.message : "Could not update group photo.",
      );
    } finally {
      setAvatarBusy(false);
    }
  };

  const saveGroupName = async () => {
    const value = (groupNameInputRef.current?.value ?? "").trim();
    if (!value || value === activeConversation.group_name) return;
    setGroupNameBusy(true);
    try {
      await updateGroupInfo({ group_name: value });
      toast.success("Group renamed");
    } catch (cause) {
      toast.error(
        cause instanceof Error ? cause.message : "Could not rename group.",
      );
    } finally {
      setGroupNameBusy(false);
    }
  };

  const confirmAddMembers = async () => {
    if (pendingMembers.length === 0 || addBusy) return;
    setAddBusy(true);
    try {
      await addMembers(pendingMembers);
      toast.success(
        `Added ${pendingMembers.map((p) => p.display_name).join(", ")}`,
      );
      setPendingMembers([]);
      setAddOpen(false);
    } catch (cause) {
      toast.error(
        cause instanceof Error ? cause.message : "Could not add members.",
      );
    } finally {
      setAddBusy(false);
    }
  };

  const confirmLeave = async () => {
    setLeaveBusy(true);
    try {
      await leaveChat();
      setLeaveOpen(false);
      onClose();
    } catch (cause) {
      toast.error(
        cause instanceof Error ? cause.message : "Could not leave the chat.",
      );
    } finally {
      setLeaveBusy(false);
    }
  };

  return (
    <>
      <AnimatePresence>
        {open ? (
          <motion.button
            key="backdrop"
            type="button"
            aria-label="Close details"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={handleClose}
            className="absolute inset-0 z-30 cursor-default bg-black/55 backdrop-blur-[1px]"
          />
        ) : null}
      </AnimatePresence>
      <AnimatePresence>
        {open ? (
          <motion.aside
            key="drawer"
        initial={{ x: 40, opacity: 0 }}
        animate={{ x: 0, opacity: 1 }}
        exit={{ x: 40, opacity: 0 }}
        transition={{ type: "spring", stiffness: 380, damping: 34 }}
        className="absolute inset-y-0 right-0 z-40 flex w-full max-w-[360px] flex-col border-l border-border bg-[#0A0A0C] shadow-[-30px_0_80px_-20px_rgba(0,0,0,0.9)]"
      >
        <header className="ios-safe-top relative flex items-center justify-between border-b border-border px-4 pb-3">
          <StatusBarBackdrop className="bg-[#0A0A0C]" />
          <h2 className="text-sm font-semibold">Details</h2>
          <button
            type="button"
            onClick={handleClose}
            className="flex size-8 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-white/5 hover:text-foreground"
            aria-label="Close details"
          >
            <X className="size-4" />
          </button>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-5 scrollbar-thin">
          <div className="flex flex-col items-center text-center">
            <div className="relative">
              <UserAvatar
                name={title}
                username={activeConversation.group_name}
                src={
                  activeConversation.is_group
                    ? activeConversation.group_avatar
                    : otherMembers(activeConversation, me.id)[0]?.profile
                        ?.avatar_url
                }
                size="2xl"
                online={online}
              />
              {activeConversation.is_group ? (
                <>
                  <button
                    type="button"
                    onClick={() => groupAvatarInputRef.current?.click()}
                    className="absolute bottom-0 right-0 flex size-7 items-center justify-center rounded-full border-2 border-[#0A0A0C] bg-[#262629] text-white transition-colors hover:bg-[#333338]"
                    aria-label="Change group photo"
                  >
                    {avatarBusy ? (
                      <Loader2 className="size-3 animate-spin" />
                    ) : (
                      <Camera className="size-3" />
                    )}
                  </button>
                  <input
                    ref={groupAvatarInputRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(event) => {
                      haptics.light();
                      const file = event.target.files?.[0];
                      if (file) void uploadGroupAvatar(file);
                      event.target.value = "";
                    }}
                  />
                </>
              ) : null}
            </div>
            <h3 className="mt-3 text-lg font-semibold tracking-tight">
              {title}
            </h3>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {activeConversation.is_group
                ? `${activeConversation.members.length} members`
                : `@${otherMembers(activeConversation, me.id)[0]?.profile?.username ?? "member"}`}
            </p>
            <Badge variant="outline" className="mt-2 text-[10px]">
              End-to-end encrypted
            </Badge>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                haptics.light();
                onOpenSearch();
              }}
              className="flex items-center justify-center gap-1.5 rounded-xl border border-border bg-white/[0.02] py-2 text-[11px] text-muted-foreground transition-colors hover:text-foreground"
            >
              <Search className="size-3.5" />
              Search
            </button>
            <div className="flex items-center justify-between gap-2 rounded-xl border border-border bg-white/[0.02] px-3 py-1.5">
              <span className="text-[11px] text-muted-foreground">Mute</span>
              <Switch
                checked={Boolean(myMember?.is_muted)}
                onCheckedChange={(value) => void muteConversation(value)}
                label="Mute notifications"
              />
            </div>
          </div>

          {activeConversation.is_group ? (
            <section className="mt-6">
              <h4 className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                Group name
              </h4>
              <div className="flex gap-2">
                <Input
                  key={activeConversation.id}
                  ref={groupNameInputRef}
                  defaultValue={activeConversation.group_name ?? ""}
                  maxLength={50}
                  className="h-9 text-xs"
                />
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => void saveGroupName()}
                  disabled={groupNameBusy}
                >
                  {groupNameBusy ? (
                    <Loader2 className="size-3 animate-spin" />
                  ) : (
                    "Save"
                  )}
                </Button>
              </div>
            </section>
          ) : null}

          <section className="mt-6">
            <div className="mb-2 flex items-center justify-between">
              <h4 className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                Chat theme
              </h4>
              {activeConversation.wallpaper_url ? (
                <button
                  type="button"
                  onClick={() => void chooseWallpaper(null, "reset")}
                  className="flex items-center gap-1 text-[10px] text-muted-foreground hover:text-foreground"
                >
                  <RotateCcw className="size-3" /> Reset
                </button>
              ) : null}
            </div>
            <div className="grid grid-cols-4 gap-2">
              {WALLPAPER_PRESETS.map((preset) => {
                const selected =
                  activeConversation.wallpaper_url ===
                  `gradient:${preset.id}`;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    title={preset.name}
                    onClick={() =>
                      void chooseWallpaper(`gradient:${preset.id}`, preset.id)
                    }
                    className={cn(
                      "relative h-12 overflow-hidden rounded-lg border border-white/10 transition-transform hover:scale-[1.04]",
                      selected && "ring-2 ring-[#3797F0] ring-offset-2 ring-offset-[#0A0A0C]",
                    )}
                    style={{ background: preset.background }}
                  >
                    {wallpaperBusy === preset.id ? (
                      <span className="absolute inset-0 flex items-center justify-center bg-black/40">
                        <Loader2 className="size-3.5 animate-spin" />
                      </span>
                    ) : null}
                  </button>
                );
              })}
              <button
                type="button"
                onClick={() => wallpaperInputRef.current?.click()}
                className="flex h-12 items-center justify-center rounded-lg border border-dashed border-white/15 text-muted-foreground transition-colors hover:border-white/30 hover:text-foreground"
                title="Upload wallpaper"
              >
                {wallpaperBusy === "upload" ||
                wallpaperBusy === "upload-after" ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <ImagePlus className="size-4" />
                )}
              </button>
              <input
                ref={wallpaperInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(event) => {
                  haptics.light();
                  const file = event.target.files?.[0];
                  if (file) void uploadWallpaper(file);
                  event.target.value = "";
                }}
              />
            </div>
          </section>

          <section className="mt-6">
            <div className="mb-1 flex items-center justify-between">
              <h4 className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                Members
              </h4>
              {activeConversation.is_group ? (
                <button
                  type="button"
                  onClick={() => {
                    haptics.light();
                    setAddOpen(true);
                  }}
                  className="flex items-center gap-1 text-[10px] text-[#7CC0FF] hover:underline"
                >
                  <Plus className="size-3" /> Add
                </button>
              ) : null}
            </div>
            <div className="space-y-0.5">
              {activeConversation.members.map((member) => (
                <div
                  key={member.user_id}
                  className="flex items-center gap-2.5 rounded-xl px-1 py-1.5"
                >
                  <UserAvatar
                    name={memberName(member)}
                    src={member.profile?.avatar_url}
                    size="md"
                    online={onlineUserIds.has(member.user_id)}
                  />
                  <div className="min-w-0 flex-1">
                    <p className="flex items-center gap-1.5 truncate text-sm font-medium">
                      {memberName(member)}
                      {member.user_id === me.id ? (
                        <span className="text-[10px] font-normal text-muted-foreground">
                          you
                        </span>
                      ) : null}
                      {member.role === "admin" ? (
                        <Badge variant="secondary" className="px-1.5 py-0 text-[9px]">
                          admin
                        </Badge>
                      ) : null}
                    </p>
                    <p className="truncate text-[11px] text-muted-foreground">
                      {member.nickname
                        ? `@${member.profile?.username ?? "member"} · ${member.profile?.display_name ?? ""}`
                        : `@${member.profile?.username ?? "member"}`}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      haptics.light();
                      openNickname(member);
                    }}
                    className="flex size-7 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-white/5 hover:text-foreground"
                    aria-label={`Edit nickname for ${memberName(member)}`}
                  >
                    <Pencil className="size-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </section>

          <section className="mt-6">
            <div className="mb-2 flex items-center justify-between">
              <h4 className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                Shared media
              </h4>
              <span className="text-[10px] text-white/25">
                {mediaItems.length}
              </span>
            </div>
            {mediaLoading ? (
              <div className="grid grid-cols-3 gap-1">
                {Array.from({ length: 6 }).map((_, index) => (
                  <div
                    key={index}
                    className="aspect-square animate-pulse rounded-md bg-white/[0.05]"
                  />
                ))}
              </div>
            ) : mediaItems.length === 0 ? (
              <p className="py-4 text-center text-[11px] text-muted-foreground">
                No shared photos yet.
              </p>
            ) : (
              <div className="grid grid-cols-3 gap-1">
                {mediaItems.map((item) => (
                  <button
                    key={item.message.id}
                    type="button"
                    onClick={() => {
                      haptics.light();
                      setSelectedMedia(item);
                    }}
                    className="aspect-square overflow-hidden rounded-md bg-white/[0.03]"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={item.url}
                      alt="Shared media"
                      loading="lazy"
                      className="size-full object-cover transition-transform hover:scale-105"
                    />
                  </button>
                ))}
              </div>
            )}
          </section>

          <section className="mt-6">
            <button
              type="button"
              onClick={() => setLeaveOpen(true)}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-[#ff4d4f]/20 bg-[#ff4d4f]/10 py-2.5 text-xs font-medium text-[#ff8a8a] transition-colors hover:bg-[#ff4d4f]/15"
            >
              <LogOut className="size-3.5" />
              {activeConversation.is_group ? "Leave group" : "Leave chat"}
            </button>
          </section>
        </div>
      </motion.aside>
        ) : null}
      </AnimatePresence>

      <Dialog
        open={Boolean(nicknameTarget)}
        onOpenChange={(open) => !open && setNicknameTarget(null)}
      >
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Chat nickname</DialogTitle>
            <DialogDescription>
              This name is only used in this conversation. Leave it empty to use
              their global display name.
            </DialogDescription>
          </DialogHeader>
          <Input
            value={nicknameValue}
            onChange={(event) => setNicknameValue(event.target.value)}
            placeholder="Nickname"
            maxLength={40}
            autoFocus
          />
          <DialogFooter className="gap-2">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => void saveNickname(true)}
              disabled={nicknameBusy || !nicknameTarget?.nickname}
            >
              Clear
            </Button>
            <Button
              size="sm"
              onClick={() => void saveNickname()}
              disabled={nicknameBusy}
            >
              {nicknameBusy ? (
                <Loader2 className="size-3 animate-spin" />
              ) : null}
              Save
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Add members</DialogTitle>
            <DialogDescription>
              A wrapped copy of the room key is created for each new member.
            </DialogDescription>
          </DialogHeader>
          <UserSearch
            selectedIds={new Set(pendingMembers.map((profile) => profile.id))}
            onToggle={(profile) =>
              setPendingMembers((current) =>
                current.some((item) => item.id === profile.id)
                  ? current.filter((item) => item.id !== profile.id)
                  : [...current, profile],
              )
            }
            excludeIds={activeConversation.members.map((member) => member.user_id)}
            multiple
            autoFocus
          />
          <DialogFooter>
            <Button
              size="sm"
              onClick={() => void confirmAddMembers()}
              disabled={pendingMembers.length === 0 || addBusy}
            >
              {addBusy ? <Loader2 className="size-3 animate-spin" /> : null}
              Add {pendingMembers.length || ""}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={leaveOpen} onOpenChange={setLeaveOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>
              {activeConversation.is_group ? "Leave group?" : "Leave chat?"}
            </DialogTitle>
            <DialogDescription>
              You&apos;ll stop receiving messages and lose access to this
              conversation&apos;s room key on this device. Others keep their
              history.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setLeaveOpen(false)}
            >
              Cancel
            </Button>
            <Button
              variant="destructive"
              size="sm"
              onClick={() => void confirmLeave()}
              disabled={leaveBusy}
            >
              {leaveBusy ? <Loader2 className="size-3 animate-spin" /> : null}
              Leave
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={Boolean(selectedMedia)}
        onOpenChange={(open) => {
          if (!open) setSelectedMedia(null);
        }}
      >
        <DialogContent className="max-w-lg">
          <DialogTitle className="sr-only">Shared media</DialogTitle>
          <DialogDescription className="sr-only">
            Preview and jump to the original message.
          </DialogDescription>
          {selectedMedia ? (
            <div className="space-y-2">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={selectedMedia.url}
                alt="Shared media"
                className="max-h-[65dvh] w-full rounded-xl object-contain"
              />
              <Button
                size="sm"
                className="w-full"
                onClick={() => {
                  const messageId = selectedMedia.message.id;
                  haptics.light();
                  revealMessage(selectedMedia.message);
                  setSelectedMedia(null);
                  handleClose();
                  setTimeout(() => {
                    window.dispatchEvent(
                      new CustomEvent("scaat:jump-to-message", {
                        detail: { messageId },
                      }),
                    );
                  }, 80);
                }}
              >
                Jump to message
              </Button>
            </div>
          ) : null}
        </DialogContent>
      </Dialog>
    </>
  );
}
