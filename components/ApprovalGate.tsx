"use client";

import * as React from "react";
import { LogOut } from "lucide-react";

import { ScaatLogo } from "@/components/ScaatLogo";
import { Button } from "@/components/ui/button";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import type { ApprovalStatus, Profile } from "@/lib/types";

export function ApprovalGate({
  profile,
  onApproved,
  onSignOut,
}: {
  profile: Profile;
  onApproved: () => void;
  onSignOut: () => void;
}) {
  const [status, setStatus] = React.useState<ApprovalStatus>(
    profile.approval_status,
  );
  const handledApproval = React.useRef(false);

  const announceApproved = React.useCallback(() => {
    if (handledApproval.current) return;
    handledApproval.current = true;
    setStatus("approved");
    onApproved();
  }, [onApproved]);

  React.useEffect(() => {
    const supabase = getSupabaseBrowserClient();
    const channel = supabase
      .channel(`approval:${profile.id}`)
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "profiles",
          filter: `id=eq.${profile.id}`,
        },
        (payload) => {
          const row = payload.new as { approval_status?: ApprovalStatus };
          if (row.approval_status === "approved") {
            announceApproved();
          } else if (row.approval_status === "rejected") {
            setStatus("rejected");
          }
        },
      )
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [profile.id, announceApproved]);

  // Realtime can miss an event if approval happens before the socket is ready.
  React.useEffect(() => {
    const supabase = getSupabaseBrowserClient();
    let cancelled = false;
    const check = async () => {
      const { data } = await supabase
        .from("profiles")
        .select("id, approval_status")
        .eq("id", profile.id)
        .maybeSingle();
      if (cancelled || !data) return;
      if (data.approval_status === "approved") announceApproved();
      else if (data.approval_status === "rejected") setStatus("rejected");
    };
    const interval = setInterval(() => {
      void check();
    }, 15_000);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [profile.id, announceApproved]);

  if (status === "approved") return null;

  if (status === "rejected") {
    return (
      <div className="relative flex min-h-dvh flex-col items-center justify-center px-5 text-center">
        <ScaatLogo size="lg" />
        <h1 className="mt-6 text-2xl font-semibold tracking-tight">
          access declined.
        </h1>
        <p className="mt-2 max-w-xs text-sm leading-relaxed text-muted-foreground">
          @creator didn&apos;t let this one through. You can try another account.
        </p>
        <Button variant="secondary" className="mt-6" onClick={onSignOut}>
          <LogOut className="size-4" />
          Sign out
        </Button>
      </div>
    );
  }

  return (
    <div className="relative flex min-h-dvh flex-col items-center justify-center px-5 text-center">
      <div
        aria-hidden
        className="pointer-events-none absolute left-1/2 top-1/3 h-[360px] w-[520px] -translate-x-1/2 -translate-y-1/2 rounded-full opacity-40 blur-[110px]"
        style={{
          background:
            "radial-gradient(closest-side, rgba(245,158,11,0.18), rgba(124,58,237,0.2), transparent)",
        }}
      />
      <div className="relative z-10 flex max-w-sm flex-col items-center">
        <ScaatLogo size="lg" />
        <div className="mt-6 flex items-center gap-2 rounded-full border border-amber-400/20 bg-amber-400/[0.06] px-3 py-1.5">
          <span className="relative flex size-2">
            <span className="absolute inline-flex size-full animate-ping rounded-full bg-amber-400 opacity-60" />
            <span className="relative inline-flex size-2 rounded-full bg-amber-400" />
          </span>
          <span className="text-[11px] font-medium text-amber-200/80">
            pending approval
          </span>
        </div>
        <h1 className="mt-5 text-2xl font-semibold tracking-tight text-balance">
          waiting on @creator to let u in.
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
          your account is private by default. once approved, this page unlocks
          automatically.
        </p>
        <a
          href="https://instagram.com/seav3n"
          target="_blank"
          rel="noopener noreferrer"
          className="mt-2 text-xs text-zinc-500 underline underline-offset-2 transition-colors hover:text-zinc-300"
        >
          instagram.com/seav3n
        </a>
        <div className="mt-6 flex items-center gap-2 rounded-full border border-border bg-white/[0.03] px-3 py-1.5 text-xs">
          <span className="text-muted-foreground">requested as</span>
          <span className="font-medium">@{profile.username}</span>
        </div>
        <Button variant="secondary" className="mt-6" onClick={onSignOut}>
          <LogOut className="size-4" />
          Sign out
        </Button>
      </div>
    </div>
  );
}
