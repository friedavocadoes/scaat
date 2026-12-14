"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Check,
  Crown,
  Eye,
  Inbox,
  KeyRound,
  Loader2,
  Mail,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { toast } from "sonner";

import { BrandMark } from "@/components/brand";
import { SplashLoader } from "@/components/loader";
import { StatusBarBackdrop } from "@/components/status-bar-backdrop";
import { UserAvatar } from "@/components/user-avatar";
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
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import {
  decryptMessageRow,
  fetchConversations,
  fetchProfile,
} from "@/lib/chat-api";
import { getCachedIdentityKey } from "@/lib/idb";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import type {
  ChatMessage,
  ConversationSummary,
  GodUser,
  LoginAccount,
  MessageRow,
  Profile,
  PublicProfile,
} from "@/lib/types";
import { cn, formatRelativeTime } from "@/lib/utils";
import { haptics } from "@/lib/haptics";
import { usePendingApprovals } from "@/hooks/usePendingApprovals";

type Tab = "requests" | "vault" | "users" | "allowlist";

type UnsentItem = {
  message: ChatMessage;
  conversation: ConversationSummary;
  sender: PublicProfile | null;
};

const TABS: Array<{ id: Tab; label: string; icon: typeof Eye }> = [
  { id: "requests", label: "Requests", icon: UserCheck },
  { id: "vault", label: "Unsent Vault", icon: Eye },
  { id: "users", label: "Users & Stealth", icon: Users },
  { id: "allowlist", label: "Auto-Approve", icon: Mail },
];

export function AdminDashboard() {
  const router = useRouter();
  const supabase = React.useMemo(() => getSupabaseBrowserClient(), []);
  const [stage, setStage] = React.useState<"loading" | "ready">("loading");
  const [me, setMe] = React.useState<Profile | null>(null);
  const [conversations, setConversations] = React.useState<
    ConversationSummary[]
  >([]);
  const [tab, setTab] = React.useState<Tab>("vault");
  const pendingCount = usePendingApprovals(true);
  const [showRejected, setShowRejected] = React.useState(false);
  const autoSelectedRequests = React.useRef(false);

  const [unsent, setUnsent] = React.useState<UnsentItem[]>([]);
  const [vaultLoading, setVaultLoading] = React.useState(false);

  const [users, setUsers] = React.useState<GodUser[]>([]);
  const [userSearch, setUserSearch] = React.useState("");
  const [usersLoading, setUsersLoading] = React.useState(false);

  const [allowlist, setAllowlist] = React.useState<string[]>([]);
  const [allowlistLoading, setAllowlistLoading] = React.useState(false);
  const [newEmail, setNewEmail] = React.useState("");
  const [allowBusy, setAllowBusy] = React.useState(false);

  const [accounts, setAccounts] = React.useState<LoginAccount[]>([]);
  const [accountsLoading, setAccountsLoading] = React.useState(false);
  const [accountsError, setAccountsError] = React.useState<string | null>(null);
  const [newUsername, setNewUsername] = React.useState("");
  const [accountBusy, setAccountBusy] = React.useState(false);
  const [deleteTarget, setDeleteTarget] = React.useState<{
    userId: string;
    label: string;
  } | null>(null);
  const [deleteBusy, setDeleteBusy] = React.useState(false);

  const loadVault = React.useCallback(
    async (list: ConversationSummary[]) => {
      setVaultLoading(true);
      try {
        const ids = list.map((conversation) => conversation.id);
        if (ids.length === 0) {
          setUnsent([]);
          return;
        }
        const { data, error } = await supabase
          .from("messages")
          .select("*")
          .eq("is_unsent", true)
          .in("conversation_id", ids)
          .order("unsent_at", { ascending: false });
        if (error) throw new Error(error.message);
        const rows = (data ?? []) as MessageRow[];
        const items = await Promise.all(
          rows.map(async (row) => {
            const conversation = list.find(
              (c) => c.id === row.conversation_id,
            )!;
            const message = await decryptMessageRow(
              row,
              conversation.roomKey,
            );
            const sender =
              conversation.members.find((m) => m.user_id === row.sender_id)
                ?.profile ?? null;
            return { message, conversation, sender };
          }),
        );
        setUnsent(items);
      } catch (cause) {
        toast.error(
          cause instanceof Error ? cause.message : "Could not load the vault.",
        );
      } finally {
        setVaultLoading(false);
      }
    },
    [supabase],
  );

  const loadUsers = React.useCallback(async () => {
    setUsersLoading(true);
    try {
      const { data, error } = await supabase.rpc("god_list_users");
      if (error) throw new Error(error.message);
      const list = (data ?? []) as GodUser[];
      setUsers(list);
      if (
        !autoSelectedRequests.current &&
        list.some((user) => user.approval_status === "pending")
      ) {
        autoSelectedRequests.current = true;
        setTab("requests");
      }
    } catch (cause) {
      toast.error(
        cause instanceof Error ? cause.message : "Could not load users.",
      );
    } finally {
      setUsersLoading(false);
    }
  }, [supabase]);

  const loadAllowlist = React.useCallback(async () => {
    setAllowlistLoading(true);
    try {
      const { data, error } = await supabase
        .from("allowed_emails")
        .select("email")
        .order("email");
      if (error) throw new Error(error.message);
      setAllowlist((data ?? []).map((row) => row.email as string));
    } catch (cause) {
      toast.error(
        cause instanceof Error ? cause.message : "Could not load the allowlist.",
      );
    } finally {
      setAllowlistLoading(false);
    }
  }, [supabase]);

  const loadAccounts = React.useCallback(async () => {
    setAccountsLoading(true);
    setAccountsError(null);
    try {
      const response = await fetch("/api/admin/users", {
        cache: "no-store",
      });
      const json = (await response.json()) as {
        accounts?: LoginAccount[];
        error?: string;
      };
      if (!response.ok) {
        throw new Error(json.error ?? "Could not load login accounts.");
      }
      setAccounts(json.accounts ?? []);
    } catch (cause) {
      setAccountsError(
        cause instanceof Error
          ? cause.message
          : "Could not load login accounts.",
      );
    } finally {
      setAccountsLoading(false);
    }
  }, []);

  React.useEffect(() => {
    let cancelled = false;
    (async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) {
        router.replace("/");
        return;
      }
      const { data: isGod } = await supabase.rpc("is_god_admin");
      if (isGod !== true) {
        router.replace("/");
        return;
      }
      const privateKey = await getCachedIdentityKey(user.id).catch(
        () => undefined,
      );
      if (!privateKey) {
        // New device: unlock the E2EE key from the main app first.
        router.replace("/");
        return;
      }
      const profile = await fetchProfile(supabase, user.id);
      if (!profile) {
        router.replace("/");
        return;
      }
      const list = await fetchConversations(
        supabase,
        user.id,
        privateKey,
      );
      if (cancelled) return;
      setMe(profile);
      setConversations(list);
      setStage("ready");
      void loadVault(list);
      void loadUsers();
      void loadAllowlist();
      void loadAccounts();
    })().catch(() => {
      router.replace("/");
    });
    return () => {
      cancelled = true;
    };
  }, [router, supabase, loadVault, loadUsers, loadAllowlist, loadAccounts]);

  if (stage === "loading" || !me) {
    return <SplashLoader label="Opening God Mode" />;
  }

  const restoreMessage = async (item: UnsentItem) => {
    const { error } = await supabase
      .from("messages")
      .update({ is_unsent: false, unsent_at: null, unsent_by: null })
      .eq("id", item.message.id);
    if (error) {
      toast.error(error.message);
      return;
    }
    setUnsent((prev) =>
      prev.filter((entry) => entry.message.id !== item.message.id),
    );
    haptics.success();
    toast.success("Message restored for everyone");
  };

  const toggleHidden = async (user: GodUser) => {
    const next = !user.is_hidden;
    const { error } = await supabase
      .from("profiles")
      .update({ is_hidden: next })
      .eq("id", user.id);
    if (error) {
      toast.error(error.message);
      return;
    }
    setUsers((prev) =>
      prev.map((entry) =>
        entry.id === user.id ? { ...entry, is_hidden: next } : entry,
      ),
    );
    toast.success(
      next ? `@${user.username} is now hidden` : `@${user.username} is visible`,
    );
  };

  const setApproval = async (
    user: GodUser,
    status: "approved" | "rejected",
  ) => {
    if (status === "approved") haptics.success();
    else haptics.medium();
    const stamp = new Date().toISOString();
    const { error } = await supabase
      .from("profiles")
      .update({
        approval_status: status,
        approved_at: status === "approved" ? stamp : null,
      })
      .eq("id", user.id);
    if (error) {
      haptics.error();
      toast.error(error.message);
      return;
    }
    setUsers((prev) =>
      prev.map((entry) =>
        entry.id === user.id
          ? {
              ...entry,
              approval_status: status,
              approved_at: status === "approved" ? stamp : null,
            }
          : entry,
      ),
    );
    toast.success(
      status === "approved"
        ? `@${user.username} approved`
        : `@${user.username} rejected`,
    );
  };

  const addEmail = async () => {
    const email = newEmail.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      toast.error("Enter a valid email address");
      return;
    }
    setAllowBusy(true);
    try {
      const { error } = await supabase
        .from("allowed_emails")
        .insert({ email });
      if (error && !error.message.toLowerCase().includes("duplicate")) {
        throw new Error(error.message);
      }
      setNewEmail("");
      setAllowlist((prev) =>
        Array.from(new Set([...prev, email])).sort(),
      );
      haptics.success();
      toast.success(`${email} can now sign in`);
    } catch (cause) {
      toast.error(
        cause instanceof Error ? cause.message : "Could not add the email.",
      );
    } finally {
      setAllowBusy(false);
    }
  };

  const removeEmail = async (email: string) => {
    haptics.medium();
    const { error } = await supabase
      .from("allowed_emails")
      .delete()
      .eq("email", email);
    if (error) {
      toast.error(error.message);
      return;
    }
    setAllowlist((prev) => prev.filter((entry) => entry !== email));
    toast.success(`${email} revoked`);
  };

  const createAccount = async () => {
    const username = newUsername
      .trim()
      .replace(/^@/, "")
      .toLowerCase();
    if (!/^[a-z0-9._]{3,30}$/.test(username)) {
      toast.error("Use 3–30 lowercase letters, numbers, dots or underscores.");
      return;
    }
    setAccountBusy(true);
    try {
      const response = await fetch("/api/admin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username }),
      });
      const json = (await response.json()) as { error?: string };
      if (!response.ok) {
        throw new Error(json.error ?? "Could not create the login account.");
      }
      setNewUsername("");
      await loadAccounts();
      haptics.success();
      toast.success(`@${username} added. They sign in at /login.`);
    } catch (cause) {
      toast.error(
        cause instanceof Error
          ? cause.message
          : "Could not create the login account.",
      );
    } finally {
      setAccountBusy(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget || deleteBusy) return;
    haptics.error();
    setDeleteBusy(true);
    try {
      const response = await fetch(
        `/api/admin/users?userId=${encodeURIComponent(deleteTarget.userId)}`,
        { method: "DELETE" },
      );
      const json = (await response.json()) as { error?: string };
      if (!response.ok) {
        throw new Error(json.error ?? "Could not delete the user.");
      }
      window.location.reload();
    } catch (cause) {
      toast.error(
        cause instanceof Error ? cause.message : "Could not delete the user.",
      );
      setDeleteBusy(false);
    }
  };

  const filteredUsers = users.filter((user) => {
    const query = userSearch.trim().toLowerCase().replace(/^@/, "");
    if (!query) return true;
    return (
      user.username.toLowerCase().includes(query) ||
      user.display_name.toLowerCase().includes(query) ||
      user.email.toLowerCase().includes(query)
    );
  });

  const requestUsers = users.filter(
    (user) =>
      user.approval_status === (showRejected ? "rejected" : "pending"),
  );

  return (
    <div className="relative min-h-dvh overflow-x-hidden bg-[#050507] pb-16">
      <div
        aria-hidden
        className="pointer-events-none absolute -top-48 left-1/2 h-[460px] w-[760px] -translate-x-1/2 rounded-full opacity-50 blur-[130px]"
        style={{
          background:
            "radial-gradient(closest-side, rgba(245,158,11,0.22), rgba(124,58,237,0.2), transparent)",
        }}
      />
      <header className="ios-safe-top relative z-10 mx-auto flex w-full max-w-5xl items-center justify-between gap-3 px-4 pb-4 sm:px-6">
        <StatusBarBackdrop className="bg-[#050507]" />
        <Link
          href="/"
          className="flex items-center gap-2 rounded-full border border-border bg-white/[0.03] px-3 py-1.5 text-xs text-muted-foreground transition-colors hover:text-foreground"
        >
          <ArrowLeft className="size-3.5" />
          Back to chats
        </Link>
        <div className="flex items-center gap-2">
          <BrandMark className="size-7 rounded-lg" />
          <span className="text-sm font-semibold tracking-tight">Scaat</span>
          <Badge className="border-amber-400/20 bg-amber-400/10 text-amber-200">
            <Crown className="size-3" /> God Mode
          </Badge>
        </div>
      </header>

      <main className="relative z-10 mx-auto w-full max-w-5xl px-4 sm:px-6">
        <div className="mb-5 mt-2">
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
            Clearance: <span className="text-gradient">creator</span>
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Signed in as @{me.username}. Unsent messages, stealth accounts, and
            invites in one place.
          </p>
        </div>

        <div className="mb-4 grid grid-cols-3 gap-2">
          {[
            { label: "Unsent", value: unsent.length, icon: Eye },
            { label: "Members", value: users.length, icon: Users },
            { label: "Invited", value: allowlist.length, icon: Mail },
          ].map(({ label, value, icon: Icon }) => (
            <div
              key={label}
              className="rounded-xl border border-border bg-[#0D0D10]/80 p-3"
            >
              <Icon className="mb-1.5 size-3.5 text-muted-foreground" />
              <p className="text-lg font-semibold leading-none">{value}</p>
              <p className="mt-1 text-[10px] uppercase tracking-wide text-muted-foreground">
                {label}
              </p>
            </div>
          ))}
        </div>

        <div className="mb-4 grid grid-cols-2 gap-1 rounded-xl border border-border bg-black/40 p-1 sm:flex">
          {TABS.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                haptics.light();
                setTab(id);
                if (id === "requests" || id === "users") void loadUsers();
              }}
              className={cn(
                "flex items-center justify-center gap-1.5 rounded-lg px-2 py-2 text-[11px] font-medium transition-colors sm:flex-1 sm:text-xs",
                tab === id
                  ? "bg-white/[0.08] text-foreground"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              <Icon className="size-3.5" />
              <span className="truncate">{label}</span>
              {id === "requests" && pendingCount > 0 ? (
                <span className="flex h-[16px] min-w-[16px] items-center justify-center rounded-full bg-red-500 px-1 text-[9px] font-bold text-white">
                  {pendingCount > 9 ? "9+" : pendingCount}
                </span>
              ) : null}
            </button>
          ))}
        </div>

        {tab === "requests" ? (
          <section className="rounded-2xl border border-border bg-[#0A0A0C]/80 p-3 sm:p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold">Access Requests</h2>
                <p className="text-[11px] text-muted-foreground">
                  Approve or reject new signups. Approved accounts unlock
                  instantly.
                </p>
              </div>
              <div className="flex items-center gap-1 rounded-lg border border-border bg-black/30 p-0.5">
                <button
                  type="button"
                  onClick={() => {
                    haptics.selection();
                    setShowRejected(false);
                  }}
                  className={cn(
                    "rounded-md px-2 py-1 text-[10px] font-medium transition-colors",
                    !showRejected
                      ? "bg-white/[0.08] text-foreground"
                      : "text-muted-foreground",
                  )}
                >
                  Pending
                </button>
                <button
                  type="button"
                  onClick={() => {
                    haptics.selection();
                    setShowRejected(true);
                  }}
                  className={cn(
                    "rounded-md px-2 py-1 text-[10px] font-medium transition-colors",
                    showRejected
                      ? "bg-white/[0.08] text-foreground"
                      : "text-muted-foreground",
                  )}
                >
                  Rejected
                </button>
                <button
                  type="button"
                  onClick={() => {
                    haptics.light();
                    void loadUsers();
                  }}
                  className="flex size-6 items-center justify-center rounded-md text-muted-foreground hover:text-foreground"
                  aria-label="Refresh requests"
                >
                  <RefreshCw
                    className={cn("size-3", usersLoading && "animate-spin")}
                  />
                </button>
              </div>
            </div>

            {usersLoading ? (
              <div className="space-y-2">
                {Array.from({ length: 3 }).map((_, index) => (
                  <Skeleton key={index} className="h-24 rounded-xl" />
                ))}
              </div>
            ) : requestUsers.length === 0 ? (
              <div className="flex flex-col items-center justify-center gap-2 py-12 text-center">
                <UserCheck className="size-6 text-white/20" />
                <p className="text-xs text-muted-foreground">
                  {showRejected ? "No rejected accounts." : "No pending requests."}
                </p>
              </div>
            ) : (
              <div className="grid gap-2 sm:grid-cols-2">
                {requestUsers.map((user) => (
                  <div
                    key={user.id}
                    className="rounded-xl border border-border bg-white/[0.02] p-3"
                  >
                    <div className="flex items-center gap-2.5">
                      <UserAvatar
                        name={user.display_name}
                        src={user.avatar_url}
                        size="md"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium">
                          {user.display_name}
                        </p>
                        <p className="truncate text-[11px] text-muted-foreground">
                          @{user.username} ·{" "}
                          {user.email.endsWith("@scaat-login.invalid")
                            ? "username login"
                            : "Google"}
                        </p>
                        <p className="truncate text-[10px] text-white/25">
                          {formatRelativeTime(
                            user.signed_up_at ?? user.updated_at,
                          )}{" "}
                          · {user.email}
                        </p>
                      </div>
                    </div>
                    <div className="mt-2.5 flex gap-1.5">
                      {showRejected ? (
                        <>
                          <Button
                            size="sm"
                            className="h-7 flex-1 text-[11px]"
                            onClick={() => void setApproval(user, "approved")}
                          >
                            <Check className="size-3" />
                            Approve
                          </Button>
                          <Button
                            size="sm"
                            variant="destructive"
                            className="h-7 text-[11px]"
                            onClick={() =>
                              setDeleteTarget({
                                userId: user.id,
                                label: `@${user.username}`,
                              })
                            }
                          >
                            <Trash2 className="size-3" />
                          </Button>
                        </>
                      ) : (
                        <>
                          <Button
                            size="sm"
                            className="h-7 flex-1 text-[11px]"
                            onClick={() => void setApproval(user, "approved")}
                          >
                            <Check className="size-3" />
                            Approve
                          </Button>
                          <Button
                            size="sm"
                            variant="destructive"
                            className="h-7 flex-1 text-[11px]"
                            onClick={() => void setApproval(user, "rejected")}
                          >
                            <X className="size-3" />
                            Reject
                          </Button>
                        </>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        ) : null}

        {tab === "vault" ? (
          <section className="rounded-2xl border border-border bg-[#0A0A0C]/80 p-3 sm:p-4">
            <div className="mb-3 flex items-center justify-between">
              <div>
                <h2 className="text-sm font-semibold">Unsent Vault</h2>
                <p className="text-[11px] text-muted-foreground">
                  Decrypted locally. Restore makes a message visible again for
                  everyone.
                </p>
              </div>
              <button
                type="button"
                onClick={() => void loadVault(conversations)}
                className="flex size-8 items-center justify-center rounded-full text-muted-foreground hover:bg-white/5 hover:text-foreground"
                aria-label="Refresh vault"
              >
                <RefreshCw
                  className={cn("size-3.5", vaultLoading && "animate-spin")}
                />
              </button>
            </div>

            {vaultLoading ? (
              <div className="space-y-2">
                {Array.from({ length: 3 }).map((_, index) => (
                  <Skeleton key={index} className="h-20 rounded-xl" />
                ))}
              </div>
            ) : unsent.length === 0 ? (
              <div className="flex flex-col items-center justify-center gap-2 py-12 text-center">
                <Inbox className="size-6 text-white/20" />
                <p className="text-xs text-muted-foreground">
                  Nothing unsent in your chats.
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                {unsent.map((item) => (
                  <div
                    key={item.message.id}
                    className="flex gap-3 rounded-xl border border-dashed border-amber-400/20 bg-amber-500/[0.03] p-3"
                  >
                    <UserAvatar
                      name={item.sender?.display_name ?? "Unknown sender"}
                      src={item.sender?.avatar_url}
                      size="sm"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                        <span className="text-xs font-semibold">
                          {item.sender?.display_name ?? "Unknown sender"}
                        </span>
                        <span className="text-[10px] text-muted-foreground">
                          {conversationLabel(item.conversation, me.id)}
                        </span>
                        <span className="ml-auto text-[10px] text-white/25">
                          {formatRelativeTime(
                            item.message.unsent_at ??
                              item.message.created_at,
                          )}
                        </span>
                      </div>
                      <UnsentContent message={item.message} />
                      <div className="mt-2 flex items-center gap-2">
                        <Button
                          size="sm"
                          variant="secondary"
                          className="h-7 text-[11px]"
                          onClick={() => void restoreMessage(item)}
                        >
                          <RotateCcw className="size-3" />
                          Bring Back / Restore
                        </Button>
                        <span className="text-[10px] text-white/25">
                          {item.message.is_unsent
                            ? "hidden from everyone else"
                            : "visible"}
                        </span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        ) : null}

        {tab === "users" ? (
          <section className="rounded-2xl border border-border bg-[#0A0A0C]/80 p-3 sm:p-4">
            <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-sm font-semibold">Users & Stealth</h2>
                <p className="text-[11px] text-muted-foreground">
                  Everyone, including hidden accounts.
                </p>
              </div>
              <div className="relative w-full sm:w-64">
                <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={userSearch}
                  onChange={(event) => setUserSearch(event.target.value)}
                  placeholder="Search name, @handle, email"
                  className="h-9 pl-8 text-xs"
                />
              </div>
            </div>

            <div className="mb-4 rounded-xl border border-border bg-black/30 p-3">
              <div className="flex items-center gap-1.5">
                <KeyRound className="size-3.5 text-[#7CC0FF]" />
                <h3 className="text-xs font-semibold">Username logins</h3>
              </div>
              <p className="mt-0.5 text-[11px] leading-relaxed text-muted-foreground">
                Add just a username. They sign in at /login; first time accepts
                any code (even blank), then they set a passcode.
              </p>
              <div className="mt-2 flex gap-2">
                <Input
                  value={newUsername}
                  onChange={(event) => setNewUsername(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") void createAccount();
                  }}
                  placeholder="@username"
                  className="h-9 text-xs"
                  autoCapitalize="none"
                  spellCheck={false}
                />
                <Button
                  size="sm"
                  onClick={() => void createAccount()}
                  disabled={accountBusy || !newUsername.trim()}
                >
                  {accountBusy ? (
                    <Loader2 className="size-3 animate-spin" />
                  ) : (
                    <UserPlus className="size-3" />
                  )}
                  Add
                </Button>
              </div>

              {accountsError ? (
                <p className="mt-2 rounded-lg border border-[#ff4d4f]/20 bg-[#ff4d4f]/10 px-2 py-1.5 text-[10px] leading-relaxed text-[#ff8a8a]">
                  {accountsError}
                </p>
              ) : accountsLoading ? (
                <div className="mt-2 space-y-1">
                  {Array.from({ length: 2 }).map((_, index) => (
                    <Skeleton key={index} className="h-8 rounded-lg" />
                  ))}
                </div>
              ) : accounts.length === 0 ? (
                <p className="mt-2 text-[11px] text-white/25">
                  No username logins yet.
                </p>
              ) : (
                <div className="mt-2 space-y-0.5">
                  {accounts.map((account) => (
                    <div
                      key={account.username}
                      className="flex items-center gap-2 rounded-lg px-1.5 py-1.5 text-xs hover:bg-white/[0.03]"
                    >
                      <UserAvatar
                        name={
                          account.profile?.display_name ?? account.username
                        }
                        src={account.profile?.avatar_url}
                        size="xs"
                      />
                      <span className="font-medium">@{account.username}</span>
                      {account.passcodeSet ? (
                        <Badge variant="success" className="text-[9px]">
                          passcode set
                        </Badge>
                      ) : (
                        <Badge variant="secondary" className="text-[9px]">
                          first login pending
                        </Badge>
                      )}
                      <span className="ml-auto text-[10px] text-white/25">
                        {account.profile ? "joined" : "pending"}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setDeleteTarget({
                            userId: account.userId,
                            label: `@${account.username}`,
                          })
                        }
                        className="flex size-7 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-[#ff4d4f]/10 hover:text-[#ff8a8a]"
                        aria-label={`Delete ${account.username}`}
                      >
                        <Trash2 className="size-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {usersLoading ? (
              <div className="space-y-2">
                {Array.from({ length: 4 }).map((_, index) => (
                  <Skeleton key={index} className="h-14 rounded-xl" />
                ))}
              </div>
            ) : filteredUsers.length === 0 ? (
              <p className="py-10 text-center text-xs text-muted-foreground">
                No members found.
              </p>
            ) : (
              <div className="space-y-1">
                {filteredUsers.map((user) => (
                  <div
                    key={user.id}
                    className="flex items-center gap-3 rounded-xl px-1.5 py-2 transition-colors hover:bg-white/[0.03]"
                  >
                    <UserAvatar
                      name={user.display_name}
                      src={user.avatar_url}
                      size="md"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="flex flex-wrap items-center gap-1.5 truncate text-sm font-medium">
                        {user.display_name}
                        <Badge
                          variant={user.is_hidden ? "secondary" : "outline"}
                          className="px-1.5 py-0 text-[9px]"
                        >
                          {user.is_hidden ? "Private" : "Public"}
                        </Badge>
                        <Badge
                          variant={
                            user.approval_status === "approved"
                              ? "success"
                              : user.approval_status === "pending"
                                ? "secondary"
                                : "outline"
                          }
                          className="px-1.5 py-0 text-[9px]"
                        >
                          {user.approval_status}
                        </Badge>
                      </p>
                      <p className="truncate text-[11px] text-muted-foreground">
                        @{user.username} ·{" "}
                        {user.email.endsWith("@scaat-login.invalid")
                          ? "username login"
                          : user.email}
                      </p>
                      <p className="text-[10px] text-white/25">
                        Last activity{" "}
                        {user.last_sign_in_at
                          ? formatRelativeTime(user.last_sign_in_at)
                          : "unknown"}
                      </p>
                    </div>
                    <Switch
                      checked={user.is_hidden}
                      onCheckedChange={() => void toggleHidden(user)}
                      label={`Toggle stealth for ${user.username}`}
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setDeleteTarget({
                          userId: user.id,
                          label: `@${user.username}`,
                        })
                      }
                      disabled={user.id === me.id}
                      className="flex size-7 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-[#ff4d4f]/10 hover:text-[#ff8a8a] disabled:pointer-events-none disabled:opacity-25"
                      aria-label={`Delete ${user.username}`}
                    >
                      <Trash2 className="size-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
        ) : null}

        {tab === "allowlist" ? (
          <section className="rounded-2xl border border-border bg-[#0A0A0C]/80 p-3 sm:p-4">
            <div className="mb-3">
              <h2 className="text-sm font-semibold">Invite Allowlist</h2>
              <p className="text-[11px] text-muted-foreground">
                Only these emails can create a Scaat account.
              </p>
            </div>

            <div className="mb-3 flex gap-2">
              <Input
                type="email"
                value={newEmail}
                onChange={(event) => setNewEmail(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") void addEmail();
                }}
                placeholder="friend@gmail.com"
                className="h-9 text-xs"
              />
              <Button
                size="sm"
                onClick={() => void addEmail()}
                disabled={allowBusy || !newEmail.trim()}
              >
                {allowBusy ? (
                  <Loader2 className="size-3 animate-spin" />
                ) : (
                  <ShieldCheck className="size-3" />
                )}
                Whitelist
              </Button>
            </div>

            {allowlistLoading ? (
              <div className="space-y-1">
                {Array.from({ length: 3 }).map((_, index) => (
                  <Skeleton key={index} className="h-9 rounded-lg" />
                ))}
              </div>
            ) : allowlist.length === 0 ? (
              <p className="py-8 text-center text-xs text-muted-foreground">
                Nobody is invited yet.
              </p>
            ) : (
              <div className="space-y-0.5">
                {allowlist.map((email) => (
                  <div
                    key={email}
                    className="flex items-center gap-2 rounded-lg px-2 py-2 text-xs hover:bg-white/[0.03]"
                  >
                    <Mail className="size-3.5 text-muted-foreground" />
                    <span className="min-w-0 flex-1 truncate">{email}</span>
                    {email === "desertncamel@gmail.com" ? (
                      <Badge className="border-amber-400/20 bg-amber-400/10 text-[9px] text-amber-200">
                        creator
                      </Badge>
                    ) : null}
                    <button
                      type="button"
                      onClick={() => void removeEmail(email)}
                      disabled={email === "desertncamel@gmail.com"}
                      className="flex size-7 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-[#ff4d4f]/10 hover:text-[#ff8a8a] disabled:pointer-events-none disabled:opacity-30"
                      aria-label={`Revoke ${email}`}
                    >
                      <Trash2 className="size-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
        ) : null}
      </main>

      <Dialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
      >
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Delete {deleteTarget?.label}?</DialogTitle>
            <DialogDescription>
              This permanently removes the account, profile, chats, messages,
              reactions, and uploaded media. It cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setDeleteTarget(null)}
            >
              Cancel
            </Button>
            <Button
              variant="destructive"
              size="sm"
              onClick={() => void confirmDelete()}
              disabled={deleteBusy}
            >
              {deleteBusy ? (
                <Loader2 className="size-3 animate-spin" />
              ) : (
                <Trash2 className="size-3" />
              )}
              Delete forever
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function conversationLabel(
  conversation: ConversationSummary,
  meId: string,
): string {
  if (conversation.is_group) {
    return conversation.group_name ?? "Group chat";
  }
  const other = conversation.members.find((member) => member.user_id !== meId);
  return other?.nickname ?? other?.profile?.display_name ?? "Direct message";
}

function UnsentContent({ message }: { message: ChatMessage }) {
  if (message.decryptError) {
    return (
      <p className="mt-1 text-[11px] text-[#ff8a8a]">
        Could not decrypt on this device (no room key).
      </p>
    );
  }
  if (
    (message.type === "gif" || message.type === "image") &&
    message.payload?.mediaUrl
  ) {
    return (
      <div className="mt-1.5 flex items-center gap-2">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={message.payload.mediaUrl}
          alt="Unsent media"
          className="h-16 w-16 rounded-lg object-cover"
        />
        <span className="text-[11px] text-muted-foreground">
          {message.type === "gif" ? "GIF" : "Photo"}
        </span>
      </div>
    );
  }
  if (message.type === "sticker" && message.payload?.mediaUrl) {
    return (
      <div className="mt-1.5 flex items-center gap-2">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={message.payload.mediaUrl}
          alt="Unsent sticker"
          className="h-16 w-16 object-contain"
        />
        <span className="text-[11px] text-muted-foreground">Sticker</span>
      </div>
    );
  }
  return (
    <p className="mt-1 line-clamp-3 whitespace-pre-wrap break-words text-xs text-foreground/70">
      {message.payload?.text ??
        message.payload?.systemText ??
        "No decrypted content"}
    </p>
  );
}
