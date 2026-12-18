<div align="center">

<img src="public/logo.png" alt="Scaat logo" width="72" />

<h1>Scaat</h1>

<p><strong>Private, End-to-End Encrypted Instagram-DM-Style Chat PWA — 100% Free to Self-Host on Vercel + Supabase.</strong></p>

<p>
  <img src="https://img.shields.io/badge/Next.js-16.5.0-000000?style=flat-square&logo=nextdotjs&logoColor=white" alt="Next.js" />
  <img src="https://img.shields.io/badge/TypeScript-strict-3178C6?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript" />
  <img src="https://img.shields.io/badge/Supabase-Postgres%20%2B%20Realtime-3FCF8E?style=flat-square&logo=supabase&logoColor=white" alt="Supabase" />
  <img src="https://img.shields.io/badge/Tailwind_CSS-4.3.3-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white" alt="Tailwind CSS" />
  <img src="https://img.shields.io/badge/Web_Crypto-E2EE-7C3AED?style=flat-square" alt="Web Crypto E2EE" />
  <img src="https://img.shields.io/badge/PWA-Ready-5A0FC8?style=flat-square" alt="PWA Ready" />
  <img src="https://img.shields.io/badge/License-MIT-22C55E?style=flat-square" alt="MIT License" />
</p>

<p>
  <a href="https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Ffriedavocadoes%2Fscaat&env=NEXT_PUBLIC_SUPABASE_URL,NEXT_PUBLIC_SUPABASE_ANON_KEY,SUPABASE_SERVICE_ROLE_KEY,KLIPY_API_KEY,NEXT_PUBLIC_VAPID_PUBLIC_KEY,VAPID_PRIVATE_KEY,VAPID_SUBJECT">
    <img src="https://vercel.com/button" alt="Deploy with Vercel" />
  </a>
</p>

</div>

## Preview

<!-- Drop your screenshots here: docs/screenshots/chat.png, stealth-stocks.png, god-mode.png -->
<p align="center">
  <img src="docs/screenshots/chat.png" alt="Scaat encrypted chat" width="32%" />
  <img src="docs/screenshots/stealth-stocks.png" alt="Stocks decoy PWA" width="32%" />
  <img src="docs/screenshots/god-mode.png" alt="God Mode admin dashboard" width="32%" />
</p>

## Features

- **True Client-Side E2EE (Web Crypto API):** AES-GCM 256-bit per-chat room keys plus PIN-wrapped user keypairs (`PBKDF2`, 100k iterations, RSA-OAEP-2048). Messages are encrypted on-device before reaching Postgres.
- **Instagram-DM UX (Mobile + Desktop):** 1-on-1 DMs and Group Chats, swipe-to-reply (left → right, touch and desktop drag), double-tap heart and emoji reactions, per-chat nicknames, custom WebP chat wallpapers, shared media gallery, fast client-side encrypted message search, pull-to-refresh, and desktop browser-tab unread indicators.
- **Rich Media & Apple Stickers:** Native OS camera capture with **Keep in Chat** vs. **View Once** disappearing photos (auto-deleted from Supabase Storage once every recipient has viewed them), `Ctrl+V` screenshot paste, KLIPY GIFs and stickers, `@emoji-mart/react`, and native iOS Apple Keyboard Stickers / Genmoji support through the `contentEditable` composer.
- **Dual-Mode PWA & Stealth “Stocks” Mode (`/markets`):** Install either the normal **Scaat** PWA or the disguised **Stocks** PWA (a realistic iOS Stocks UI with live/simulated quotes). Secret trigger (`scaatman` in stock search), RAM-only E2EE keys, instant session wipe on backgrounding, and disguised stock-alert push notifications.
- **On-Device Decrypted Web Push (iOS 16.4+ & Android):** Zero-cost VAPID push via `web-push`. Normal mode decrypts previews inside `public/sw.js` using IndexedDB room keys; foreground suppression prevents duplicate phone alerts while chatting.
- **Approval Queue & God Mode Admin Panel (`/admin`):** Open Google OAuth and Username signups gated by an admin approval queue with live red badge counts, private-by-default stealth accounts, and an Unsent Vault.
- **$0/Month Architecture:** Built for Vercel Hobby + Supabase Free Tier: client-side WebP compression, the `/api/health` keep-alive endpoint, and no paid push or media SaaS.

## Tech Stack

| Layer | Technology |
| --- | --- |
| Framework | Next.js **16.5.0** (App Router, Turbopack, Cache Components, `proxy.ts`) |
| Language | TypeScript **^5** (`strict: true`) |
| UI runtime | React **19.3.1** + React DOM **19.3.1** |
| Styling | Tailwind CSS **4.3.3**, Shadcn-style primitives, `class-variance-authority`, `clsx`, `tailwind-merge` |
| Motion | Framer Motion **^15.0.1** |
| Icons | Lucide React **^1.88.0** |
| Backend | Supabase (Postgres, Auth, Realtime, Storage) via `@supabase/ssr` **^0.12.7** and `@supabase/supabase-js` **^2.120.0** |
| E2EE | Web Crypto API: AES-GCM-256, RSA-OAEP-2048, PBKDF2-SHA256 |
| Media | `browser-image-compression` **^2.0.2**, KLIPY API, `@emoji-mart/react` **^1.1.1** + `@emoji-mart/data` **^1.2.1** |
| Push | `web-push` **^4.0.0** with VAPID |
| Haptics | `vibration` **^0.1.1** |
| Toasts | Sonner **^2.0.8** |
| PWA | Native Next.js metadata + static manifests + vanilla `public/sw.js` |

## Self-Hosting in 5 Minutes

### Step 1: Fork & clone

```bash
git clone https://github.com/friedavocadoes/scaat.git
cd scaat
npm install
```

> The repo ships `.npmrc` with `legacy-peer-deps=true` because `@emoji-mart/react` declares a React 18 peer range.

Create `.env.local` from the example in Step 5.

### Step 2: Supabase setup & migrations

1. Create a free project at [supabase.com](https://supabase.com).
2. Open **SQL Editor** and run every file in `supabase/migrations/` **in numeric order**:
   - `001_init.sql` — core tables, invite allowlist, RLS, Storage buckets, Realtime publication.
   - `002_admin_stealth_unsend.sql` — soft unsend, God Mode, stealth accounts, creator seed.
   - `003_username_login.sql` — username/passcode login accounts and full user purge.
   - `004_pwa_push_stealth.sql` — notification preference and `push_subscriptions`.
   - `005_push_foreground_state.sql` — foreground presence for push suppression.
   - `006_approval_queue_and_private_default.sql` — open signups, approval queue, private-by-default accounts.
   - `007_disappearing_media_and_mute.sql` — View Once metadata and per-chat mute.
3. **Google OAuth:** In [Google Cloud Console](https://console.cloud.google.com) create a Web OAuth client with redirect URI `https://<project-ref>.supabase.co/auth/v1/callback`. In Supabase → **Authentication → Providers → Google**, enable it and paste the client ID/secret.
4. In **Authentication → URL Configuration**, set your Site URL and allowlist `http://localhost:3000/auth/callback` plus `https://your-app.vercel.app/auth/callback`.
5. Ensure **Realtime** is enabled for the project. The migrations add the required tables to the `supabase_realtime` publication, including `profiles` for the approval queue.

`allowed_emails` is now a **VIP auto-approve list**, not a signup gate. New accounts are `pending` and `is_hidden = true` until @creator approves them in God Mode.

### Step 3: Customize admin identity (important for forks)

The creator identity is hard-coded in a few places. Change the email and username consistently, and pick a handle that is not already reserved. Exact references (line numbers may drift):

| What | Where |
| --- | --- |
| Creator email + username checks | `supabase/migrations/002_admin_stealth_unsend.sql` (L74–75 reserved-handle trigger, L102–103 `is_god_admin()`, L252 allowlist seed) |
| Creator auto-approval | `supabase/migrations/006_approval_queue_and_private_default.sql` (L69–70 in `profiles_auto_approve`) |
| Reserved username + protected delete | `app/api/admin/users/route.ts` (L132, L250–251) |
| Sidebar God Mode UI check | `components/chat/chat-provider.tsx` (L141) |
| Creator badge / non-deletable allowlist row | `components/admin/admin-dashboard.tsx` (L1046, L1054) |
| VAPID contact fallback | `app/api/push/send/route.ts` (L71) and `.env.example` (L15) |
| Contact link | `components/auth/auth-screen.tsx` (L129, L134) and `components/ApprovalGate.tsx` (L131, L136) |

If you change the creator username, keep the reserved-handle triggers in sync so nobody else can claim it.

### Step 4: Generate free VAPID keys & API keys

```bash
npx web-push generate-vapid-keys
```

- **KLIPY** (GIFs/stickers): create a free API key at [docs.klipy.com](https://docs.klipy.com).
- **Finnhub** (optional, live Stocks quotes): free key at [finnhub.io](https://finnhub.io).
- **Supabase service role:** Project Settings → API → `service_role` (server-side only).

### Step 5: Environment variables

| Variable | Required | Where to get it | Client/Server |
| --- | --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Yes | Supabase → Project Settings → API | Client + Server |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Yes | Supabase → Project Settings → API | Client + Server |
| `SUPABASE_SERVICE_ROLE_KEY` | Yes for push, username login, admin user management, health | Supabase → Project Settings → API | **Server only** |
| `KLIPY_API_KEY` | Yes for GIFs/stickers | KLIPY partner panel | **Server only** |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY` | Yes for Web Push | `npx web-push generate-vapid-keys` | Client + Server |
| `VAPID_PRIVATE_KEY` | Yes for Web Push | `npx web-push generate-vapid-keys` | **Server only** |
| `VAPID_SUBJECT` | Recommended | `mailto:you@example.com` or your site URL | **Server only** |
| `FINNHUB_API_KEY` | Optional | finnhub.io | **Server only** |

### Step 6: Customizing app icons

Drop replacement PNGs into `public/icons/` using the same filenames:

| File | Dimensions | Notes |
| --- | --- | --- |
| `scaat-192.png` | 192×192 | Scaat PWA manifest |
| `scaat-512.png` | 512×512 | Scaat PWA manifest, maskable |
| `scaat-apple-touch.png` | 180×180 | iOS Home Screen; keep opaque (no transparency) |
| `stocks-192.png` | 192×192 | Stocks PWA manifest |
| `stocks-512.png` | 512×512 | Stocks PWA manifest, maskable |
| `stocks-apple-touch.png` | 180×180 | iOS Home Screen; keep opaque (no transparency) |

Apple Touch icons are composited on a black background by iOS, so transparent corners can look wrong. Use opaque artwork.

### Step 7: Deploy to Vercel & prevent Supabase pausing

1. Import the fork into Vercel (Hobby plan) and add every environment variable above.
2. Deploy, then update the Supabase Site URL and redirect allowlist with your production domain.
3. Free-tier Supabase projects pause after inactivity. Point a free cron monitor ([cron-job.org](https://cron-job.org), [UptimeRobot](https://uptimerobot.com), etc.) at `GET https://your-app.vercel.app/api/health` every 3 days. It runs a lightweight allowlist count and returns `{ "status": "ok", "timestamp": "..." }`.

## Security Architecture

Scaat uses three layers:

1. **Database boundary (RLS + approval gate):** Postgres Row Level Security scopes every table. New accounts are private and `pending` until @creator approves them; `is_approved_user()`, `is_conversation_member()`, and `is_god_admin()` keep policies non-recursive. Pending users can only read/update their own profile row.
2. **Client-side E2EE (Web Crypto):** Each user has an RSA-OAEP identity keypair; the private key is wrapped with a PIN-derived AES key (PBKDF2). Each chat has an AES-GCM-256 room key wrapped per member. Message payloads are encrypted before insert. Supabase stores ciphertext, IVs, wrapped keys, and public keys only.
3. **Secretive Mode:** `/markets` is a full Stocks decoy PWA. Entering via `scaatman` uses session-only state, keeps unwrapped keys in RAM, wipes on backgrounding, signs out locally, and preserves push subscriptions for disguised notifications.

**What the server still sees:** Supabase/Postgres sees account identities, conversation membership, timestamps, unread/last-read state, ciphertext sizes, storage paths (including View Once objects), and push endpoints. It never sees message plaintext. Normal-mode push payloads contain sender/group display metadata and ciphertext (decrypted by the service worker); Secretive push payloads are fake stock alerts with no Scaat metadata. Like any browser E2EE app, a compromised endpoint could read plaintext, and a 6-digit PIN is brute-forceable offline if the wrapped key is stolen.

## Contributing

Read [`AGENTS.md`](AGENTS.md) before changing code, then see [`CONTRIBUTING.md`](CONTRIBUTING.md) for the branch/build/PR flow.

## License

[MIT](LICENSE) © 2026 Gautham (@friedavocadoes)
