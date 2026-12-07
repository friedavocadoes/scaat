"use server";

import { createClient } from "@/lib/supabase/server";

/**
 * Server Action used by the profile menu to clear the Supabase session
 * cookies. The browser client also signs out locally, then the UI resets.
 */
export async function signOutAction(): Promise<{ ok: boolean }> {
  const supabase = await createClient();
  await supabase.auth.signOut();
  return { ok: true };
}
