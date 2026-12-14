# Scaat

A private, approval-gated, Instagram-DM-style chat app. Messages are encrypted in
the browser with AES-GCM before they ever reach Supabase, and new accounts wait
for @creator's approval before unlocking.

Built to run entirely on free tiers: **Vercel Hobby** + **Supabase Free Tier**.

## Features

- Invite-only Google OAuth, enforced by a trigger on `auth.users`.
- End-to-end encryption: RSA-OAEP identity keys, a 6-digit PIN (PBKDF2,
  100k iterations) wrapping the private key, and per-chat AES-GCM-256 room keys.
- Private key cached in the browser's IndexedDB; unlock once per device.
- 1:1 DMs (deduplicated) and named group chats.
- Live messages, presence dots, typing indicators, and read receipts
  (Realtime `postgres_changes` + `presence` + `broadcast`).
- Replies, double-tap ❤️ reactions, quick reaction pill, full emoji picker,
  reaction badges with who-reacted lists.
- Instagram-style **swipe-left reply** on touch and desktop, with a quoting
  banner and jump-to-original.
- **Unsend** (soft delete) while God Mode `@creator` can still decrypt, restore,
  or nuke unsent messages.
- **Stealth accounts**: hide yourself from directory search; exact @username
  lookup still works.
- **God Mode** at `/admin` (server- and client-gated): unsent vault, approval
  requests, user directory, and VIP auto-approve management.
- **Dual-mode PWA**: installable as normal Scaat or as the Stocks decoy; Web
  Push with per-mode routing; Secretive Mode wipes on background and keeps
  push subscriptions for disguised alerts.
- GIFs and stickers from **KLIPY** (never re-hosted, never Tenor).
- Image, avatar, group icon, and wallpaper compression to WebP in the browser
  (`browser-image-compression`, 0.2 MB / 1600 px) before upload.
- Per-chat nicknames, 8 curated dark mesh wallpapers plus custom uploads,
  group rename/photo/add-members/leave.
- OLED dark theme, Shadcn-style primitives, Tailwind CSS, Framer Motion.

## Stack

Next.js 16 App Router (TypeScript, Server Actions, Route Handlers) · Supabase
(Auth, Postgres, Realtime, Storage) via `@supabase/ssr` · Tailwind CSS ·
Shadcn-style UI · Lucide · Framer Motion · Emoji Mart · KLIPY · Vercel.

> The project pins Next.js 16 conventions: `proxy.ts` replaces
> `middleware.ts`, and Cache Components is enabled. Read the bundled docs in
> `node_modules/next/dist/docs/` before changing framework-level code.

## 1. Create the Supabase project

1. Create a project at [supabase.com](https://supabase.com) (free tier).
2. Open **SQL Editor**, paste all of
   [`supabase/migrations/001_init.sql`](supabase/migrations/001_init.sql), run it,
   then run
   [`supabase/migrations/002_admin_stealth_unsend.sql`](supabase/migrations/002_admin_stealth_unsend.sql),
   [`supabase/migrations/003_username_login.sql`](supabase/migrations/003_username_login.sql),
   and
   [`supabase/migrations/004_pwa_push_stealth.sql`](supabase/migrations/004_pwa_push_stealth.sql),
   [`supabase/migrations/005_push_foreground_state.sql`](supabase/migrations/005_push_foreground_state.sql),
   and
   [`supabase/migrations/006_approval_queue_and_private_default.sql`](supabase/migrations/006_approval_queue_and_private_default.sql).
   They are idempotent and create every table, trigger, RLS policy, Realtime
   publication entry, and Storage bucket.
   Migration 002 seeds `desertncamel@gmail.com` in the allowlist so the creator
   account can sign in immediately.
3. `allowed_emails` is now a **VIP auto-approve list**, not a signup gate.
   Anyone can sign up and wait for approval; emails in this table skip the
   queue:

   ```sql
   insert into public.allowed_emails (email)
   values ('you@gmail.com')
   on conflict (email) do nothing;
   ```

   New accounts are private (`is_hidden = true`) and `pending` until @creator
   approves them from **God Mode → Requests**.

## 2. Google OAuth

1. In [Google Cloud Console](https://console.cloud.google.com), create an
   OAuth client (Web application).
2. Authorized redirect URI (this must be the Supabase callback, not the app):

   ```
   https://<project-ref>.supabase.co/auth/v1/callback
   ```

3. In Supabase → **Authentication → Providers → Google**, enable it and paste
   the Google client ID and secret.
4. In Supabase → **Authentication → URL Configuration**:
   - Site URL: `http://localhost:3000` (or your production URL)
   - Additional redirect URLs:
     `http://localhost:3000/auth/callback`,
     `https://your-app.vercel.app/auth/callback`

## 3. Environment variables

Copy `.env.example` to `.env.local`:

```bash
NEXT_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=<anon key>
KLIPY_API_KEY=<key from docs.klipy.com>
SUPABASE_SERVICE_ROLE_KEY=<optional, for /api/health>
```

`KLIPY_API_KEY` is server-only and used by `/api/media/search` for GIF and
sticker trending/search. `SUPABASE_SERVICE_ROLE_KEY` is server-only and powers
`/api/health`, username/code login, and full user deletion; without it the app
still runs for Google sign-in but those server features return 503.

### Username / code login

God Mode can also pre-create or reserve a login account with just a username.
The invited person opens `/login`, enters `@username` and any 6-digit code
(blank is accepted on the first login), then sets their own 6-digit passcode.
Subsequent logins require that passcode. This flow uses a synthetic Supabase
auth email and a magic-link token generated server-side, so it needs the
service role key. Keep Supabase's Email provider enabled (the app never shows
an email form; it only generates tokens).

### PWA, push and the Stocks decoy

- `public/manifests/scaat.json` and `stocks.json` install two distinct PWAs.
- Generate VAPID keys with `npx web-push generate-vapid-keys` and set
  `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, and `VAPID_SUBJECT`.
- Optional `FINNHUB_API_KEY` powers live quotes on `/markets`; without it the
  decoy uses realistic simulated ticks.
- Enter Secretive Mode by typing `scaatman` in the Stocks search bar. Keys stay
  in RAM, backgrounding wipes the session back to `/markets`, and push
  subscriptions survive so Stocks alerts keep arriving.

## 4. Run

```bash
npm install
npm run dev
```

Open http://localhost:3000, continue with Google using an allowlisted email,
pick a username, display name, optional photo, and a 6-digit PIN.

```bash
npm run build       # production build + type check
npm run typecheck   # tsc --noEmit
npm run lint        # eslint
```

## 5. Deploy to Vercel

1. Import the repo into Vercel (Hobby plan) and add the environment variables
   from step 3.
2. Deploy, then add `https://<your-domain>/auth/callback` to the Supabase
   redirect URLs and set the Supabase Site URL to your production domain.
3. Optional: point a free cron monitor (cron-job.org, UptimeRobot, etc.) at
   `GET https://<your-domain>/api/health` every 3 days to keep the free
   Supabase project from pausing. It returns
   `{ "status": "ok", "timestamp": "..." }`.

## Storage buckets

| Bucket | Purpose | Access |
| --- | --- | --- |
| `avatars` | profile and group photos | public read, authenticated write to own folder |
| `chat-wallpapers` | custom chat wallpapers | public read, authenticated write to own folder |
| `chat-media` | images sent in chats | public read, authenticated write to own folder |

GIFs and stickers are **not** stored: their KLIPY CDN URLs travel inside the
encrypted message payload. Paths include unguessable UUIDs, and every write is
RLS-checked to the uploader's `auth.uid()` folder.

## Security model

1. **Approval queue** — signups are open, but new profiles start `pending` and
   private. RLS on conversations, members and messages requires
   `is_approved_user()`; pending users can only see/update their own profile.
   `allowed_emails`, the creator email, and `@creator` auto-approve.
2. **RLS everywhere** — every public table has RLS. A `SECURITY DEFINER`
   `is_conversation_member(uuid)` helper prevents recursive
   `conversation_members` policies. Column grants keep `email`,
   `encrypted_private_key`, and `key_salt` out of other users' reach;
   `get_my_key_material()` only ever returns your own row. Message rows only
   allow updates to `reactions`; membership rows only allow `nickname` and
   `last_read_at`.
3. **E2EE** — plaintext never leaves the browser. The server stores ciphertext,
   IVs, wrapped room keys, and public keys only.
4. **Admin & unsend** — unsending is a soft update that keeps ciphertext for God
   Mode; a trigger only lets the sender unsend and only `@creator` restore or
   edit unsend metadata. `is_god_admin()` is a `SECURITY DEFINER` check against
   the creator email/username, and admin RLS policies cover every core table.
   Hidden accounts remain fully visible to God Mode.
5. **Username login** — auth users are created server-side with a synthetic
   email and a `login_accounts` row; clients never see that table or passcode
   hashes. First login accepts any code, then the user sets a 6-digit passcode
   (bcrypt). Deleting a user purges their profile, chats, messages, reactions,
   allowlist entry, login account, storage folder, and auth user.

Honest limitations of this design: Supabase sees metadata (who talks to whom,
timestamps, message sizes), uploaded media files are access-controlled by
unguessable URLs rather than encrypted content, a 6-digit PIN can be
brute-forced offline by someone who steals the wrapped key, members keep the
same room key (no rotation on removal), and a newly added member can read the
group's earlier history. Unsent messages are retained in Postgres for recovery
until nuked. These are trade-offs of the requested design, not accidents.

## Layout

```
app/                    routes, auth callback, health + media APIs, server action
app/admin/              server-gated God Mode dashboard
app/login/              username + 6-digit passcode login
components/             auth/landing, onboarding, chat, admin, shadcn-style primitives
lib/                    crypto, IndexedDB, Supabase clients, data access, KLIPY
supabase/migrations/    001 base · 002 admin/unsend · 003 username login · 004 push · 005 presence · 006 approval
proxy.ts                Supabase SSR session refresh (Next 16 "middleware")
```
