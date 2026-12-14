import { getSupabaseBrowserClient } from "@/lib/supabase/client";

const SECRETIVE_KEY = "scaat_secretive_mode";
const OAUTH_PENDING_KEY = "scaat_oauth_pending";
const MEDIA_PICKER_KEY = "scaat_media_picker_pending";
const OAUTH_PENDING_TTL = 90_000;
const MEDIA_PICKER_TTL = 120_000;

export function isSecretiveMode(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return sessionStorage.getItem(SECRETIVE_KEY) === "1";
  } catch {
    return false;
  }
}

export function enterSecretiveMode() {
  try {
    sessionStorage.setItem(SECRETIVE_KEY, "1");
  } catch {
    /* storage can be unavailable in private mode */
  }
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event("scaat:secretive-changed"));
  }
}

export function markOauthPending() {
  try {
    sessionStorage.setItem(OAUTH_PENDING_KEY, String(Date.now()));
  } catch {
    /* ignore */
  }
}

export function clearOauthPending() {
  try {
    sessionStorage.removeItem(OAUTH_PENDING_KEY);
  } catch {
    /* ignore */
  }
}

export function isOauthPending(): boolean {
  try {
    const raw = sessionStorage.getItem(OAUTH_PENDING_KEY);
    if (!raw) return false;
    const timestamp = Number(raw);
    if (!Number.isFinite(timestamp)) return false;
    if (Date.now() - timestamp > OAUTH_PENDING_TTL) {
      sessionStorage.removeItem(OAUTH_PENDING_KEY);
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

/** Secretive sessions must never persist private/room keys to disk. */
export function canPersistKeys(): boolean {
  return !isSecretiveMode();
}

export function markMediaPickerPending() {
  try {
    sessionStorage.setItem(MEDIA_PICKER_KEY, String(Date.now()));
  } catch {
    /* ignore */
  }
}

export function clearMediaPickerPending() {
  try {
    sessionStorage.removeItem(MEDIA_PICKER_KEY);
  } catch {
    /* ignore */
  }
}

export function isMediaPickerPending(): boolean {
  try {
    const raw = sessionStorage.getItem(MEDIA_PICKER_KEY);
    if (!raw) return false;
    const timestamp = Number(raw);
    if (!Number.isFinite(timestamp)) return false;
    if (Date.now() - timestamp > MEDIA_PICKER_TTL) {
      sessionStorage.removeItem(MEDIA_PICKER_KEY);
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

const STOCKS_COVER_ROWS = [
  ["AAPL", "242.50", "+0.84%", "#30D158"],
  ["NVDA", "187.40", "+2.41%", "#30D158"],
  ["TSLA", "428.90", "-1.85%", "#FF453A"],
  ["MSFT", "512.30", "+1.12%", "#30D158"],
  ["AMZN", "238.70", "+0.36%", "#30D158"],
  ["META", "663.20", "-0.42%", "#FF453A"],
];

function renderStocksCover() {
  if (typeof document === "undefined") return;
  if (document.getElementById("scaat-panic-cover")) return;
  const cover = document.createElement("div");
  cover.id = "scaat-panic-cover";
  cover.style.cssText =
    "position:fixed;inset:0;z-index:2147483647;background:#000;color:#fff;overflow:hidden;font-family:-apple-system,BlinkMacSystemFont,'SF Pro Text','Segoe UI',sans-serif";
  cover.innerHTML = `
    <div style="padding:max(18px,env(safe-area-inset-top)) 20px 8px">
      <div style="font-size:34px;font-weight:700;letter-spacing:-1.2px;line-height:1.1">Stocks</div>
      <div style="font-size:13px;color:#8E8E93;margin-top:3px">Markets</div>
    </div>
    <div style="margin:12px 16px;background:#1C1C1E;border-radius:10px;padding:10px 12px;color:#8E8E93;font-size:15px">Search</div>
    <div style="display:flex;gap:8px;padding:8px 16px 12px">
      ${["S&amp;P 500", "NASDAQ", "DOW"]
        .map(
          (label, index) => `
        <div style="flex:1;background:#1C1C1E;border-radius:12px;padding:8px 10px">
          <div style="font-size:10px;color:#8E8E93">${label}</div>
          <div style="font-size:15px;font-weight:600">${["6,842.12", "20,114.6", "47,251.8"][index]}</div>
          <div style="font-size:11px;color:${index === 2 ? "#FF453A" : "#30D158"}">${index === 2 ? "-0.21%" : "+0.64%"}</div>
        </div>`,
        )
        .join("")}
    </div>
    <div style="padding:0 16px;font-size:11px;font-weight:600;color:#8E8E93;text-transform:uppercase;letter-spacing:.5px">Watchlist</div>
    ${STOCKS_COVER_ROWS.map(
      ([symbol, price, change, color]) => `
      <div style="display:flex;align-items:center;padding:13px 16px;border-bottom:1px solid #1C1C1E">
        <div style="width:86px">
          <div style="font-size:15px;font-weight:600">${symbol}</div>
          <div style="font-size:10px;color:#8E8E93">Market</div>
        </div>
        <svg width="70" height="24" viewBox="0 0 70 24" style="flex:1;min-width:0" aria-hidden="true">
          <polyline points="0,18 10,14 20,16 30,9 40,12 50,6 60,8 70,3" fill="none" stroke="${color}" stroke-width="1.6" stroke-linecap="round"/>
        </svg>
        <div style="text-align:right;min-width:70px">
          <div style="font-size:15px;font-weight:500">${price}</div>
          <div style="display:inline-block;margin-top:2px;background:${color}22;color:${color};border-radius:5px;padding:1px 5px;font-size:11px;font-weight:600">${change}</div>
        </div>
      </div>`,
    ).join("")}
  `;
  document.body.appendChild(cover);
}

function clearSupabaseBrowserState() {
  try {
    for (const cookie of document.cookie.split(";")) {
      const name = cookie.split("=")[0]?.trim();
      if (!name || !name.startsWith("sb-")) continue;
      document.cookie = `${name}=; Max-Age=0; path=/; SameSite=Lax`;
      document.cookie = `${name}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/`;
    }
  } catch {
    /* ignore */
  }
  try {
    for (const key of Object.keys(localStorage)) {
      if (key.startsWith("sb-")) localStorage.removeItem(key);
    }
  } catch {
    /* ignore */
  }
  try {
    sessionStorage.clear();
  } catch {
    /* ignore */
  }
}

/**
 * Panic exit: synchronously paint an opaque Stocks cover, drop key references,
 * clear the local auth session, then replace the current history entry with
 * /markets. Push subscription rows are intentionally left untouched.
 */
export function panicToStocks() {
  if (typeof window === "undefined") return;

  renderStocksCover();
  window.dispatchEvent(new Event("scaat:wipe"));
  clearSupabaseBrowserState();

  try {
    void getSupabaseBrowserClient()
      .auth.signOut({ scope: "local" })
      .catch(() => undefined);
  } catch {
    /* env may be missing; cookies are already cleared */
  }

  window.location.replace("/markets");
}
