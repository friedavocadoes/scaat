import { NextResponse, type NextRequest } from "next/server";
import { normalizeKlipyResponse } from "@/lib/klipy";
import { createClient } from "@/lib/supabase/server";

const KLIPY_BASE = "https://api.klipy.com/api/v1";

export async function GET(request: NextRequest) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json(
      { items: [], hasNext: false, error: "Unauthorized" },
      { status: 401 },
    );
  }

  const apiKey = process.env.KLIPY_API_KEY;
  if (!apiKey) {
    return NextResponse.json(
      { items: [], error: "KLIPY_API_KEY is not configured", hasNext: false },
      { status: 503 },
    );
  }

  const params = request.nextUrl.searchParams;
  const kind = params.get("kind") === "sticker" ? "sticker" : "gif";
  const query = (params.get("q") ?? "").trim().slice(0, 80);
  const page = Math.max(1, Number(params.get("page") ?? "1") || 1);
  const collection = kind === "sticker" ? "stickers" : "gifs";
  const action = query ? "search" : "trending";

  const url = new URL(
    `${KLIPY_BASE}/${encodeURIComponent(apiKey)}/${collection}/${action}`,
  );
  url.searchParams.set("page", String(page));
  url.searchParams.set("per_page", "24");
  if (query) url.searchParams.set("q", query);

  try {
    const response = await fetch(url, {
      headers: { Accept: "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) {
      return NextResponse.json(
        {
          items: [],
          hasNext: false,
          error:
            response.status === 429
              ? "KLIPY rate limit reached. Try again in a moment."
              : `KLIPY request failed (${response.status})`,
        },
        { status: response.status === 429 ? 429 : 502 },
      );
    }
    const json: unknown = await response.json();
    const { items, hasNext } = normalizeKlipyResponse(json, kind);
    return NextResponse.json(
      { items, hasNext, page },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    return NextResponse.json(
      { items: [], hasNext: false, error: "Could not reach KLIPY" },
      { status: 502 },
    );
  }
}
