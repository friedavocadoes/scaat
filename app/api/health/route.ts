import { connection } from "next/server";
import { createAdminClient, createAnonClient } from "@/lib/supabase/server";

/**
 * Free-tier keep-alive. Ping this every 3 days from an external cron monitor
 * (cron-job.org, UptimeRobot, Vercel Cron on a paid plan, etc.) so the
 * Supabase project is never paused for inactivity.
 */
export async function GET() {
  await connection();

  const timestamp = new Date().toISOString();
  try {
    const supabase = createAdminClient() ?? createAnonClient();
    const { error } = await supabase
      .from("allowed_emails")
      .select("*", { count: "exact", head: true });
    if (error) {
      console.error("[health] allowlist query failed:", error.message);
      return Response.json(
        { status: "error", timestamp },
        { status: 503 },
      );
    }
    return Response.json({ status: "ok", timestamp });
  } catch (error) {
    console.error("[health] Supabase unreachable:", error);
    return Response.json(
      { status: "error", timestamp },
      { status: 503 },
    );
  }
}
