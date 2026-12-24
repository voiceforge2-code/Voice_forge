# Voice & Dub Forge

Voice & Dub Forge (`https://voice-forge.in`) is a browser-first, **strict BYOK-only** voice-over, dubbing, stem-separation, and video-editing studio PWA supporting **45 languages**.

## Tech Stack
- **Frontend:** React 19, TypeScript, Vite 8, Tailwind CSS v4, Web Audio API, `vite-plugin-pwa`
- **Auth (Optional):** Supabase Auth (`sjpijizgmloeijjlcuta`, PKCE flow)
- **AI Features:** 100% client-side **BYOK (Bring Your Own Key)** — zero developer/server AI API keys are required or stored on the server.
- **Hosting:** Vercel static SPA (`vercel.json` + serverless `api/health.ts` & `api/contact.ts`) or Docker (`server.ts`).

## Quick Start (Local Development)

1. Install dependencies:
   ```bash
   npm ci
   ```
2. Copy `.env.example` to `.env` and set your public Supabase keys (optional — studio works offline without login):
   ```env
   VITE_SUPABASE_URL=https://sjpijizgmloeijjlcuta.supabase.co
   VITE_SUPABASE_ANON_KEY=your_public_anon_or_publishable_key
   ```
   > Never place a `service_role` key, database password, or personal AI key in `.env` or frontend code.
3. Run locally:
   ```bash
   npm run dev
   ```
   Open `http://localhost:3000`.

## Scripts

| Command | Purpose |
| :--- | :--- |
| `npm run dev` | Start local dev server (`tsx server.ts`) |
| `npm start` | Start server (`npx tsx server.ts`) |
| `npm run lint` | TypeScript typecheck (`tsc --noEmit`) |
| `npm run check:i18n -- --locales-only` | Verify all 45 locale JSONs & 44 guide files |
| `npm test` | Run unit tests (`30` tests via `tsx --test`) |
| `npm run build` | Build production SPA & PWA into `dist/` |
| `npm run clean` | Cross-platform clean (`dist/`, `server.js`, `dev-dist/`) |

## Deploying to Vercel
1. Connect this repository in Vercel.
2. Add Environment Variables: `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.
3. Vercel automatically uses [vercel.json](vercel.json) (`npm run build` → `dist/`, SPA rewrites, security headers) and serves `/api/health` and `/api/contact`.
4. Run [supabase_delete_user.sql](supabase_delete_user.sql) once in **Supabase Dashboard → SQL Editor** so user account deletion works end-to-end.

## Documentation
- [USER_GUIDE.md](USER_GUIDE.md) — Step-by-step user manual
- [SECURITY.md](SECURITY.md) — Security checklist & OWASP hardening
- [ARCHITECTURE.md](ARCHITECTURE.md) — Architecture, API table, runbook & known issues
- [CHANGELOG.md](CHANGELOG.md) — Release history
