# Contributing to Scaat

Thanks for being here. Scaat is a small, opinionated codebase and contributions of every size are welcome.

## Before you start

1. Read [`AGENTS.md`](AGENTS.md). It is the technical contract for this repo and applies to humans and AI agents alike.
2. Fork the repo and create a branch:
   ```bash
   git checkout -b feat/your-change
   ```
3. Install dependencies and create your local env file:
   ```bash
   npm install
   cp .env.example .env.local
   ```
   Fill in your own Supabase, KLIPY, VAPID, and optional Finnhub values. Never commit `.env.local`.

## Making a change

- Keep the existing architecture and conventions intact. This project uses Next.js 16 App Router, TypeScript strict mode, Tailwind CSS, Shadcn-style primitives, and `@supabase/ssr`.
- Do not add outdated PWA wrappers, Tenor, or legacy Supabase auth helpers. See `AGENTS.md` for the full prohibited list.
- Any new SQL migration must be idempotent and numbered sequentially (`008_...sql` is next).
- Preserve E2EE boundaries: plaintext message content must never reach Supabase or server logs.
- Respect the iOS keyboard, Apple sticker, Secretive Mode, and push-notification invariants documented in `AGENTS.md`.

## Before opening a PR

Run the full verification:

```bash
npm run build
```

This must pass with zero TypeScript and ESLint errors. Include a short description of the change, screenshots for UI work, and any migration or env-var notes.

## Security

- Never commit `.env.local`, service-role keys, VAPID private keys, or any other secret.
- Report security-sensitive issues privately to the maintainer instead of opening a public issue with exploit details.

By contributing you agree that your work is licensed under the repository's [MIT License](LICENSE).
