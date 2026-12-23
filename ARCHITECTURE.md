# VoiceForge Architecture, Operations & Handover

## 1. Architecture Overview

```mermaid
flowchart LR
  User["User Browser / Mobile PWA"] --> Static["Static Bundle (React 19 + Vite)"]
  Static --> Audio["Local Web Audio API (Editor / Stems / Video Export)"]
  Static --> IDB["Local Storage (IndexedDB + localStorage)"]
  Static --> Server["Express Server (server.ts)"]
  Server --> Health["/health & /ready"]
  Server --> Contact["POST /api/contact (rate-limited)"]
  Static -->|BYOK HTTPS| AI["User's Own AI Provider (Gemini / Claude / OpenAI / OpenRouter / Groq)"]
  Static -->|Auth & RPC| Supa["Supabase Auth + Postgres"]
```

- **Frontend**: React 19, TypeScript, Vite 8, Tailwind CSS v4, Web Audio API, `vite-plugin-pwa`, central 45-language JSON i18n (`src/locales/*.json`).
- **Backend (`server.ts`)**: Stateless Express server serving `dist/` in production, security headers, structured JSON logging with `X-Request-Id`, `/health`, `/ready`, `/api/health`, `/auth/callback`, rate-limited `/api/contact`, and permanently disabled `/api/gemini/generate` (`403`).
- **Storage**: Primarily client-side IndexedDB (`voiceforge_idb`, `voiceforge_arena_idb`) and `localStorage`; optional user auth via Supabase.

## 2. API Endpoints

| Method | Path | Purpose | Notes |
| :--- | :--- | :--- | :--- |
| `GET` | `/health` | Liveness probe | Returns `200 { ok: true, service, status, uptimeSec }` |
| `GET` | `/ready` | Readiness probe | Returns `200` when ready, `503` if prod `dist/` missing |
| `GET` | `/api/health` | API status | Confirms `sharedGeminiProxy: false, byokOnly: true` |
| `GET` | `/auth/callback` | OAuth popup bridge | Origin-locked `window.opener.postMessage` |
| `POST` | `/api/contact` | Contact inquiry | Rate-limited (`5 / 10 min / IP`), `64kb` max body |
| `POST` | `/api/gemini/generate` | Disabled proxy | Always returns `403 Forbidden` (BYOK-only) |

## 3. Environment Variables

See `.env.example` for exact template names:
- `PORT` — HTTP port (default `3000`).
- `NODE_ENV` — `production` when running built `dist/`.
- `VITE_SUPABASE_URL` — Public Supabase project URL (optional; enables auth).
- `VITE_SUPABASE_ANON_KEY` — Public Supabase anon/publishable key (never put `service_role` in frontend env!).
- `VITE_FIREBASE_API_KEY` — Optional email auth check fallback.

> **Never** commit `.env`, `service_role` keys, OAuth client secrets, or personal AI API keys.

## 4. Sections 6–17 Coverage Matrix

| Section | Status | Summary |
| :--- | :--- | :--- |
| **6. Security Hardening** | Done (code) | See [SECURITY.md](SECURITY.md). |
| **7. Payments & Subscriptions** | N/A (free app) | No monetization exists yet. If added later: use Razorpay/Stripe, verify webhooks server-side with HMAC, make webhooks idempotent, enforce server-side entitlements, and handle GST/invoices/refunds. |
| **8. Error Handling & Logging** | Done (code) / Manual (alerts) | Structured JSON logs, `X-Request-Id`, global error handler, `/health` & `/ready`. Manual: connect Sentry DSN & uptime monitor after hosting. |
| **9. Performance & Scalability** | Partial | Stateless server, immutable asset caching, PWA service worker, gzip via CDN. **Pending optimization**: lazy-load the 44 non-English locale JSONs via dynamic `import()` to shrink the `7.76 MB` JS bundle for low-end Android. |
| **10. AI / Third-Party APIs** | Done (BYOK-only) | Zero server keys; users provide their own keys in Settings and manage their own quotas/billing. |
| **11. Data Privacy & Legal** | Done (P1) / Manual (P2) | Unchecked consent boxes, DPDP-aligned Privacy & Terms (no "Consent Manager" claim, 90-day grievance, Nominee, under-18), `purgeLocalStudioData()`, and `supabase/delete_user_rpc.sql`. Manual: run SQL RPC, configure email inboxes, legal review. |
| **12. Emails & Notifications** | Manual | Configure custom SMTP (Resend / Postmark / SES) with SPF/DKIM in Supabase Auth for verification & reset emails. |
| **13. Frontend Quality** | Done / Ongoing | 45 locales (100% parity checked), RTL support, loading/empty/error states, form validation, `robots.txt`, `sitemap.xml`, `security.txt`, `.htaccess`, `_headers`. |
| **14. Testing & Quality** | Done (core) | `npm run lint`, `npm run check:i18n -- --locales-only`, `npm test` (30/30 passing), live `/browser` QA on Video Editor & Voice Editor. Pending: live QA on Dubbing Studio, AI Coach, Arena, Settings/Legal. |
| **15. DevOps & Deployment** | Done (templates) / Manual (infra) | `Dockerfile`, `.dockerignore`, `docker-compose.yml`, `.github/workflows/ci.yml`. Manual: hosting setup, SSL, domain DNS, automated Supabase backups & restore drill. |
| **16. Mobile-Specific** | PWA Ready / Native Manual | `manifest.json`, service worker, `median.config.json`. Native Keychain/Keystore, cert pinning, obfuscation, and Play Store/App Store signing apply only if packaging native APK/IPA. |
| **17. Documentation & Handover** | Done | `README.md`, `SECURITY.md`, `ARCHITECTURE.md`, `CHANGELOG.md`. |

## 5. Runbook (Common Problems)
- **Site returns `503` on `/ready`**: Run `npm run build` so `dist/index.html` exists before starting production server.
- **Account deletion fails in console**: Confirm `supabase/delete_user_rpc.sql` was executed in Supabase SQL Editor.
- **Google OAuth popup blocked or fails**: Verify Authorized Redirect URI in Google Cloud matches `https://<project-ref>.supabase.co/auth/v1/callback`, and add live domain in Supabase Authentication → URL Configuration.
- **Rollback**: Redeploy previous container image tag / Git commit in CI or hosting dashboard.

## 6. Estimated Hosting Cost (Approximate)
- **Launch scale (static PWA + free/starter Supabase + BYOK)**: **$0 – $25 / month** (Cloudflare Pages/Vercel free tier or small container, Supabase free/Pro starter; AI cost is $0 to developer due to BYOK).
- **10x scale (heavy traffic / cross-device Arena backend)**: **$100 – $300+ / month** depending on Supabase/Postgres compute, Realtime connections, Redis/WebSocket workers, and email provider volume. Set cloud billing budget alerts at 50% and 80%.

## 7. Known Issues & TODO
1. **Arena Multiplayer**: Currently browser-local (`BroadcastChannel` + `IndexedDB`). Needs a real backend (Supabase Realtime / WebSocket server) for cross-device online rooms.
2. **Low-end Android Bundle Size**: Main bundle `dist/assets/index-*.js` is `~7.76 MB` due to static imports of all 45 locale JSONs; convert to dynamic `import()`.
3. **Voice Editor minor polish**: `Space` key shortcut when focused on non-button UI, `<select>` vertical text alignment, and Home tab yellow badge contrast.
4. **Video Editor minor polish**: Initial canvas preview frame at `0.00s` is black until seeked (`1.0s`+); Arabic RTL shows `(.WebM)` as `(WebM.)` due to bidi punctuation.
5. **Remaining Live QA Modules**: Dubbing Studio (`DubStudio`), AI Coach / Drills, Arena, Progress / Guides / Settings.
