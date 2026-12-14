"use client";

import * as React from "react";

import { getSupabaseBrowserClient } from "@/lib/supabase/client";

/**
 * Live count of pending access requests for God Mode. Realtime on profiles
 * is safe because the profiles SELECT policy is own-row + God Mode only.
 */
export function usePendingApprovals(enabled: boolean) {
  const [count, setCount] = React.useState(0);

  React.useEffect(() => {
    if (!enabled) return;
    const supabase = getSupabaseBrowserClient();
    let cancelled = false;

    const load = async () => {
      const { count: pending, error } = await supabase
        .from("profiles")
        .select("id", { count: "exact", head: true })
        .eq("approval_status", "pending");
      if (!cancelled && !error) setCount(pending ?? 0);
    };

    void load();
    const onRefresh = () => {
      void load();
    };
    window.addEventListener("scaat:refresh-approvals", onRefresh);
    const channel = supabase
      .channel(`pending-approvals:${crypto.randomUUID()}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "profiles" },
        () => {
          void load();
        },
      )
      .subscribe();

    return () => {
      cancelled = true;
      window.removeEventListener("scaat:refresh-approvals", onRefresh);
      void supabase.removeChannel(channel);
    };
  }, [enabled]);

  return count;
}
