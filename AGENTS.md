# AGENTS.md

Technical contract for every human or AI contributor working in this repository. Read it before editing anything.

## Project Identity

**Scaat** is a private, Instagram-DM-style chat PWA built with:

- **Next.js 16 App Router + TypeScript strict mode**
- **Tailwind CSS 4** with Shadcn-style primitives and Lucide icons
- **Framer Motion** for gesture and transition work
- **Supabase** (PostgreSQL, Auth, Realtime, Storage) through `@supabase/ssr`
- **Web Crypto API** for client-side end-to-end encryption
- **Dual-mode PWA**: normal Scaat plus a disguised “Stocks” app at `/markets`
- **Web Push** through `web-push` and a vanilla service worker

Messages are encrypted in the browser before they reach Postgres. The server must never receive plaintext message content.

## Verified Directory Map

```
app/                         Next.js App Router routes
  admin/                     God Mode dashboard (server-gated)
  api/                       Route handlers (auth, media, push, stocks, health)
  auth/callback/             Supabase OAuth callback
  login/                     Username + passcode login
  markets/                   Stocks decoy PWA
  layout.tsx                 Root metadata, fonts, Toaster, SW registrar
  page.tsx                   Mounts <AppRoot />
components/                  React UI (chat, admin, auth, onboarding, markets, pwa, ui)
hooks/                       useVisualViewport, useTabNotifications, usePendingApprovals
lib/                         Crypto, Supabase clients, chat data access, search, stocks, push
public/
  icons/                     Six PWA PNG icons
  manifests/                 scaat.json + stocks.json
  sw.js                      Vanilla service worker (push only)
  logo.png                   Brand logo
supabase/migrations/         SQL migrations, applied in numeric order
proxy.ts                     Supabase SSR session refresh (Next.js 16 “middleware”)
next.config.ts               Cache Components, partial prefetching, Turbopack CSS rule
components.json              Shadcn configuration
```

Next.js 16 in this repo uses **`proxy.ts`**, not `middleware.ts`, and has **Cache Components** enabled. Before changing framework-level behavior, read the bundled docs in `node_modules/next/dist/docs/` instead of relying on older Next.js knowledge.

## Non-Negotiable Rules

### Prohibited libraries

- **NO outdated PWA wrappers:** never install `next-pwa`, `@ducanh2912/next-pwa`, `workbox-webpack-plugin`, or any Webpack-based PWA plugin. Use native Next.js metadata, static `public/manifests/*.json`, and the vanilla `public/sw.js`.
- **NO Tenor API:** Tenor is not used. GIFs and stickers go through `/api/media/search` with the **KLIPY API** (`KLIPY_API_KEY`).
- **NO legacy Supabase helpers:** use `@supabase/ssr` + `@supabase/supabase-js`. Never add `@supabase/auth-helpers-nextjs`.

### iOS Web Push invariant

`public/sw.js` **MUST always** call `self.registration.showNotification(...)` inside `event.waitUntil(...)` for every `push` event. Never suppress a notification inside the service worker: iOS WebKit revokes push subscriptions after repeated silent pushes. Foreground suppression belongs in `/api/push/send`, using `push_subscriptions.is_foreground` and `last_foreground_at`.

### iOS keyboard & viewport invariant

The chat shell is a single `position: fixed` container sized strictly by `hooks/useVisualViewport.ts` (`height` and `top`). Never add a second `keyboardHeight` padding, margin, or transform, and never stack another `env(safe-area-inset-bottom)` wrapper inside the chat/composer. Full-screen overlays and lightboxes must render through `createPortal(..., document.body)` and use `.ios-safe-top`.

### Keep the mobile keyboard and Apple stickers working

- Never put `disabled={isSending}` on the `contentEditable` composer.
- Keep `onPointerDown={(e) => e.preventDefault()}` on the Send control.
- Use the non-interactive sibling `<span>` placeholder, never CSS `:empty::before`.
- Preserve inline `<img>` / blob interception for iOS Genmoji and Apple Keyboard Stickers.
- Keep the send control mounted through the send cycle.

### Secretive Mode (`/markets`) invariants

- Secretive Mode E2EE keys stay strictly in **RAM**. Never write them to IndexedDB or localStorage.
- Never leak `"Scaat"`, unread counts, sender names, or message content into `document.title`, favicons, or secretive Web Push payloads.
- Preserve `scaat_oauth_pending` and `scaat_media_picker_pending` grace flags before invoking OAuth or OS file/camera pickers, so `SecretiveGuard` does not wipe the session mid-handoff.
- On wipe, always use `supabase.auth.signOut({ scope: 'local' })` so other devices stay signed in.
- `/markets` must show zero mention of Scaat once the install sheet is dismissed or the app is standalone. The `scaatman` search trigger is intentionally undocumented in the UI.

### E2EE & storage invariants

- Never send plaintext message content to Supabase or server logs.
- Room keys are AES-GCM 256-bit, wrapped per member with their RSA-OAEP public key.
- The private key is wrapped with a PIN-derived key (PBKDF2-SHA256, 100k iterations) and cached only as a non-extractable `CryptoKey` in IndexedDB (normal mode) or memory (Secretive Mode).
- Compress uploaded images client-side to `.webp` via `browser-image-compression`; uploads use `cacheControl: '31536000'`.
- View-Once media must call `/api/media/consume-view-once` on close so the storage object is deleted once every recipient has viewed it.

## Database & Migration Rules

Existing migrations, in order:

```
001_init.sql
002_admin_stealth_unsend.sql
003_username_login.sql
004_pwa_push_stealth.sql
005_push_foreground_state.sql
006_approval_queue_and_private_default.sql
007_disappearing_media_and_mute.sql
```

**All new SQL migrations must be idempotent and numbered sequentially, starting at `008_<descriptive_name>.sql`.**

RLS is non-recursive thanks to `SECURITY DEFINER` helpers:

- `is_conversation_member(conv_id)` — membership without recursing through `conversation_members` policies.
- `is_god_admin()` — creator check by email/username.
- `is_approved_user()` — God Mode or an `approval_status = 'approved'` profile.

Keep `search_path` pinned (`set search_path = public` or `public, extensions` where `pgcrypto` is needed) on every `SECURITY DEFINER` function.

## Development & Verification Commands

```bash
npm run dev        # next dev
npm run build      # next build (TypeScript + production build)
npm run start      # next start
npm run lint       # eslint
npm run typecheck  # tsc --noEmit
```

**Mandatory pre-finish checklist:** `npm run build` must pass with zero TypeScript or ESLint errors before any task is considered complete. For UI changes, also verify the relevant mobile/desktop behavior manually where possible.

## Working Style

- Read the surrounding code before editing; match existing patterns and naming.
- Preserve user work and avoid unrelated refactors.
- Prefer dedicated tools over shell commands where available.
- When touching crypto, RLS, push, or Secretive Mode, re-read the invariants above and test the full flow.
