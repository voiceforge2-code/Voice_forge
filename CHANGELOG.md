# Changelog

## [1.0.0] - 2026-12-18
### Added
- Central JSON i18n architecture across **45 languages** (`1,608` keys each + `44` localized guide files) with `scripts/check-i18n.mjs` parity verifier.
- Dual independent header language selectors (**UI Language** + **Dub/Practice Language**).
- DPDP-aligned Privacy & Terms disclosures (no "Consent Manager" claim, 90-day grievance redressal, Nominee option, under-18 safeguards, vendor responsibility).
- `purgeLocalStudioData()` inside `deleteUserAccount()` to wipe local IndexedDB & studio `localStorage` keys on account deletion.
- Ready-to-run `supabase/delete_user_rpc.sql` for server-side Supabase account deletion.
- Standard web, security, and SEO files: `public/.htaccess`, `public/_headers`, `public/.well-known/security.txt`, `public/robots.txt`, `public/sitemap.xml`.
- DevOps & CI: `Dockerfile`, `.dockerignore`, `docker-compose.yml`, `.github/workflows/ci.yml`.
- Handover docs: `SECURITY.md`, `ARCHITECTURE.md`, `CHANGELOG.md`, updated `README.md`.
- `/ready` readiness endpoint, `X-Request-Id` structured JSON logging, HSTS header on HTTPS, and global Express error handler in `server.ts`.

### Fixed
- Strict BYOK-only hardening: disabled `POST /api/gemini/generate` (`403`), removed shared proxy & wildcard OAuth `postMessage`, lowered JSON limit to `64kb`, added rate limit on `POST /api/contact`, removed reflected path in `404` responses.
- Video Editor: fixed blank Upload/Replace button keys, snapped color grading preset values to slider `step: 5` multiples, verified all 13 transitions + stacked secondary FX + `.WebM` export in live browser QA.
- Voice Editor: fixed double colon (`Trim::`), dynamic `Stop Preview` `aria-label`, and Auto-Trim instruction (`Click Apply Trim to crop.`), verified all presets, 13 DSP sliders, stem separation, and `.WAV`/`.MP3` exports in live browser QA.
- Raised Workbox `maximumFileSizeToCacheInBytes` to `12 MB` so PWA builds succeed cleanly.
