import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const next = searchParams.get("next") ?? "/";
  const secretive = searchParams.get("mode") === "secretive";

  if (!code) {
    const target = new URL("/", origin);
    target.searchParams.set("auth_error", "missing_code");
    if (secretive) target.searchParams.set("secretive", "1");
    return NextResponse.redirect(target);
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.exchangeCodeForSession(code);
  if (error) {
    const target = new URL("/", origin);
    target.searchParams.set("auth_error", error.message);
    if (secretive) target.searchParams.set("secretive", "1");
    return NextResponse.redirect(target);
  }

  const target = new URL(next.startsWith("/") ? next : "/", origin);
  if (secretive) target.searchParams.set("secretive", "1");
  return NextResponse.redirect(target);
}
