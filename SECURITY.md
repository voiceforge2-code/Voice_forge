# VoiceForge Security Checklist

Last updated: 2026-12-18

## Completed in Code
- **Strict BYOK-Only AI Model**: Zero developer/server AI API keys shipped. `POST /api/gemini/generate` is permanently disabled (`403 Forbidden`). Users supply their own keys directly over HTTPS to their chosen provider.
- **Security Headers** ([server.ts](server.ts), [public/.htaccess](public/.htaccess), [public/_headers](public/_headers)):
  - `Content-Security-Policy` (`object-src 'none'`, `base-uri 'self'`, `frame-ancestors 'self'`, HTTPS-only `connect-src`)
  - `X-Content-Type-Options: nosniff`
  - `X-Frame-Options: SAMEORIGIN`
  - `Referrer-Policy: strict-origin-when-cross-origin`
  - `Permissions-Policy: microphone=(self), autoplay=(self)` (plus `camera=(self)` in static host headers)
  - `Strict-Transport-Security` (HSTS) enabled on HTTPS requests
  - `X-Powered-By` disabled
- **XSS / Injection / Dangerous Sinks**:
  - React JSX auto-escaping; `0` occurrences of `dangerouslySetInnerHTML`, `innerHTML`, `outerHTML`, `document.write`, `eval(`, or `new Function` in `src/`.
  - `404` handler no longer reflects request path.
  - OAuth callback `postMessage` target origin locked to `window.location.origin`.
- **Rate Limiting & Payload Bounds**:
  - `express.json` body limit lowered to `64kb`.
  - `POST /api/contact` rate-limited to `5` requests per `10 min` per IP (`429`).
- **Privacy & Account Deletion (Part P1)**:
  - Signup checkboxes (`Terms`, `Privacy`, optional `Marketing`) default unchecked and block signup when required boxes are unticked.
  - `deleteUserAccount()` calls `supabase.rpc('delete_user')`, signs out, and runs `purgeLocalStudioData()` to wipe IndexedDB (`voiceforge_idb`, `voiceforge_db_v1`, `voiceforge_arena_idb`) and user `localStorage` keys.
  - Ready-to-run SQL RPC provided at [supabase/delete_user_rpc.sql](supabase/delete_user_rpc.sql) with strict `auth.uid()` check and `authenticated`-only execute grant.
- **Structured Logging & Error Handling**:
  - `X-Request-Id` correlation header on every response.
  - JSON logs for API/health events with zero passwords, tokens, emails, or message bodies.
  - Global Express error handler prevents stack-trace leaks.
- **Dependency Audit**:
  - `npm audit --omit=dev` (2026-12-18): `0` critical, `0` high, `4` moderate, `0` low.
- **Standard Disclosure & Crawler Files**:
  - `public/.well-known/security.txt`, `public/robots.txt`, `public/sitemap.xml`.

## Remaining / Manual Actions Required
- Run [supabase/delete_user_rpc.sql](supabase/delete_user_rpc.sql) in Supabase SQL Editor and test end-to-end deletion with a real test account.
- Review and update the 4 moderate `npm audit` advisories periodically (`npm audit`).
- Configure HTTPS termination / CDN WAF (Cloudflare or hosting provider) and enforce HSTS in production.
- Add Sentry (or equivalent crash monitoring) and external uptime monitoring on `/health` and `/ready` once deployed.
- If adding server-side file uploads, backend database tables, or payments later, implement: MIME + magic-byte validation, virus scanning, CSRF tokens for cookie sessions, server-side webhook HMAC verification, and idempotent payment ledgers.
- If enabling cross-device **Arena** multiplayer, build a real authenticated backend (Supabase Realtime / WebSocket cluster + Redis) with server-side vote validation and anti-abuse rate limits.
