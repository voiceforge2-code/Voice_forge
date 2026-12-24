import crypto from 'crypto';
import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import {fileURLToPath} from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);

const CSP_HEADER = [
  "default-src 'self' 'unsafe-inline' data: blob:",
  "script-src 'self' 'unsafe-inline' 'unsafe-eval' 'wasm-unsafe-eval' blob: data:",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' https://fonts.gstatic.com data:",
  "img-src 'self' data: blob: https:",
  "media-src 'self' data: blob: https:",
  "connect-src 'self' https://generativelanguage.googleapis.com https://api.anthropic.com https://api.openai.com https://openrouter.ai https://api.groq.com https: wss: data: blob:",
  "worker-src 'self' blob: data:",
  "child-src 'self' blob:",
  "frame-src 'self' blob: data: https:",
  "object-src 'none'",
  "base-uri 'self'",
  "frame-ancestors 'self'",
].join('; ');

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const CONTACT_RATE_WINDOW_MS = 10 * 60 * 1000;
const CONTACT_RATE_MAX = 5;
const contactRateMap = new Map<string, {count: number; resetAt: number}>();

function logEvent(level: 'info' | 'warn' | 'error', event: string, meta: Record<string, unknown> = {}) {
  const entry = {
    ts: new Date().toISOString(),
    level,
    service: 'voiceforge',
    event,
    ...meta,
  };
  if (level === 'error') {
    console.error(JSON.stringify(entry));
  } else if (level === 'warn') {
    console.warn(JSON.stringify(entry));
  } else {
    console.info(JSON.stringify(entry));
  }
}

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({limit: '64kb'}));

  app.use((req, res, next) => {
    const incomingId = typeof req.headers['x-request-id'] === 'string' ? req.headers['x-request-id'].trim() : '';
    const requestId = /^[a-zA-Z0-9._-]{8,64}$/.test(incomingId) ? incomingId : crypto.randomUUID();
    res.locals.requestId = requestId;
    res.setHeader('X-Request-Id', requestId);
    res.setHeader('Content-Security-Policy', CSP_HEADER);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'microphone=(self), autoplay=(self)');
    if (req.secure || req.headers['x-forwarded-proto'] === 'https') {
      res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    }

    const start = Date.now();
    res.on('finish', () => {
      if (req.path.startsWith('/api/') || req.path === '/health' || req.path === '/ready') {
        logEvent(res.statusCode >= 500 ? 'error' : res.statusCode >= 400 ? 'warn' : 'info', 'http_request', {
          requestId,
          method: req.method,
          path: req.path,
          status: res.statusCode,
          durationMs: Date.now() - start,
        });
      }
    });
    next();
  });

  // Strict BYOK-only: never expose a developer/server API key.
  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      service: 'voiceforge',
      domain: 'voice-forge.in',
      sharedGeminiProxy: false,
      byokOnly: true,
    });
  });

  app.get(['/auth/callback', '/auth/callback/'], (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.type('text/html; charset=utf-8').send(`<!doctype html>
<html>
  <head><meta charset="utf-8"><title>Voice &amp; Dub Forge OAuth Verification</title></head>
  <body style="background:#05070e;color:#fff;font-family:sans-serif;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0;">
    <p>Authentication response received. Returning to Voice &amp; Dub Forge...</p>
    <script>
      if (window.opener && window.location.origin) {
        window.opener.postMessage({ type: 'OAUTH_AUTH_CALLBACK', search: window.location.search, hash: window.location.hash }, window.location.origin);
        window.close();
      } else {
        window.location.href = '/';
      }
    </script>
  </body>
</html>`);
  });

  app.post('/api/contact', (req, res) => {
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    const now = Date.now();
    const bucket = contactRateMap.get(ip);
    if (!bucket || now > bucket.resetAt) {
      contactRateMap.set(ip, {count: 1, resetAt: now + CONTACT_RATE_WINDOW_MS});
    } else if (bucket.count >= CONTACT_RATE_MAX) {
      res.status(429).json({ok: false, error: 'Too many messages sent. Please wait a few minutes before retrying.'});
      return;
    } else {
      bucket.count += 1;
    }
    const body = (req.body || {}) as {name?: unknown; email?: unknown; message?: unknown};
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    const email = typeof body.email === 'string' ? body.email.trim() : '';
    const message = typeof body.message === 'string' ? body.message.trim() : '';

    if (name.length < 2 || name.length > 100) {
      res.status(400).json({ok: false, error: 'Please provide your name (2–100 characters).'});
      return;
    }
    if (!EMAIL_REGEX.test(email) || email.length > 160) {
      res.status(400).json({ok: false, error: 'Please provide a valid email address.'});
      return;
    }
    if (message.length < 10 || message.length > 2500) {
      res.status(400).json({ok: false, error: 'Message must be between 10 and 2500 characters.'});
      return;
    }

    const mailtoUrl = `mailto:support@voice-forge.in?subject=${encodeURIComponent(
      `Voice & Dub Forge Support Inquiry from ${name}`,
    )}&body=${encodeURIComponent(`${message}\n\nReply to: ${email}`)}`;
    logEvent('warn', 'contact_email_unconfigured', {msgLength: message.length});

    res.status(503).json({
      ok: false,
      emailServiceConfigured: false,
      mailtoUrl,
      error:
        'Automated contact email delivery is not configured yet. Please email support@voice-forge.in directly.',
    });
  });

  app.post('/api/gemini/generate', (_req, res) => {
    res.status(403).json({
      error:
        'BYOK-only mode: shared server API access is permanently disabled. Add your own personal API key in Settings.',
    });
  });

  return app;
}

async function startServer() {
  const app = createApp();
  const httpServer = http.createServer(app);
  const distPath = path.resolve(__dirname, 'dist');
  const distIndexPath = path.join(distPath, 'index.html');
  const hasDist = fs.existsSync(distIndexPath);
  const isCloudRun = Boolean(process.env.K_SERVICE || process.env.GAE_ENV);
  const isExplicitProd = process.env.NODE_ENV === 'production' || isCloudRun;
  const isProd = isExplicitProd && hasDist;

  app.get('/health', (_req, res) => {
    res.json({ok: true, service: 'voiceforge', status: 'healthy', uptimeSec: Math.round(process.uptime())});
  });

  app.get('/ready', (_req, res) => {
    const ready = !isProd || hasDist;
    res.status(ready ? 200 : 503).json({
      ok: ready,
      service: 'voiceforge',
      status: ready ? 'ready' : 'not_ready',
      mode: isProd ? 'production' : 'development',
    });
  });

  if (!isProd) {
    const {createServer: createViteServer} = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        port: PORT,
        hmr: false,
        ws: {server: httpServer},
        allowedHosts: true,
      },
      appType: 'spa',
    });
    app.use((req, res, next) => {
      const accept = req.headers.accept || '';
      if (req.method === 'GET' && (req.path === '/' || accept.includes('text/html'))) {
        res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
      }
      next();
    });
    app.use(vite.middlewares);
  } else {
    const NON_HTML_PREFIXES = ['/src/', '/@', '/node_modules/', '/assets/', '/api/'];
    const NON_HTML_EXT_RE =
      /\.(?:js|mjs|cjs|ts|tsx|jsx|css|map|wasm|json|webmanifest|png|jpe?g|gif|webp|svg|ico|woff2?|ttf|eot|mp3|wav|mp4|webm|xml|txt)$/i;

    const getBuiltEntryAssets = (): {jsPath: string | null; cssPath: string | null} => {
      try {
        const html = fs.readFileSync(distIndexPath, 'utf8');
        const jsMatch = html.match(/<script[^>]+src="(\/assets\/[^"]+\.js)"/i);
        const cssMatch = html.match(/<link[^>]+href="(\/assets\/[^"]+\.css)"/i);
        return {
          jsPath: jsMatch ? jsMatch[1] : null,
          cssPath: cssMatch ? cssMatch[1] : null,
        };
      } catch {
        return {jsPath: null, cssPath: null};
      }
    };

    // Recover gracefully if a stale browser/SW cache served an older dev index.html
    // against the compiled production server.
    app.get(['/@vite/client', '/@vite-plugin-pwa/pwa-entry-point-loaded'], (_req, res) => {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
      res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
      res.status(200).send(
        'export const createHotContext = () => ({ accept(){}, dispose(){}, invalidate(){}, decline(){}, on(){}, off(){}, send(){} });\nexport const injectIntoGlobalHook = () => {};\nexport default {};\n',
      );
    });

    app.get('/src/main.tsx', (_req, res) => {
      const {jsPath, cssPath} = getBuiltEntryAssets();
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
      res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
      if (!jsPath) {
        res.status(200).send('window.location.reload();\n');
        return;
      }
      const bootScript = `
(async () => {
  try {
    if ('serviceWorker' in navigator) {
      const regs = await navigator.serviceWorker.getRegistrations();
      await Promise.all(regs.map((r) => r.unregister().catch(() => false)));
    }
    if ('caches' in window) {
      const keys = await caches.keys();
      await Promise.all(keys.map((k) => caches.delete(k).catch(() => false)));
    }
  } catch {}
  const cssHref = ${JSON.stringify(cssPath)};
  if (cssHref && !document.querySelector('link[href="' + cssHref + '"]')) {
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.crossOrigin = '';
    link.href = cssHref;
    document.head.appendChild(link);
  }
  await import(${JSON.stringify(jsPath)});
})();
`;
      res.status(200).send(bootScript);
    });

    app.use(
      express.static(distPath, {
        index: 'index.html',
        setHeaders(res, filePath) {
          const base = path.basename(filePath);
          const lower = filePath.toLowerCase();
          if (lower.endsWith('.js') || lower.endsWith('.mjs')) {
            res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
          } else if (lower.endsWith('.css')) {
            res.setHeader('Content-Type', 'text/css; charset=utf-8');
          } else if (lower.endsWith('.wasm')) {
            res.setHeader('Content-Type', 'application/wasm');
          } else if (base === 'manifest.json' || lower.endsWith('.webmanifest')) {
            res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
          }

          if (
            base === 'sw.js' ||
            base === 'registerSW.js' ||
            base.startsWith('workbox-') ||
            base === 'manifest.json' ||
            base === 'index.html' ||
            lower.endsWith('.html')
          ) {
            res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
            res.setHeader('Pragma', 'no-cache');
            res.setHeader('Expires', '0');
          } else if (filePath.includes(`${path.sep}assets${path.sep}`)) {
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          }
        },
      }),
    );

    app.get('*', (req, res) => {
      const reqPath = req.path || '/';
      if (
        NON_HTML_PREFIXES.some((prefix) => reqPath.startsWith(prefix)) ||
        NON_HTML_EXT_RE.test(reqPath)
      ) {
        res.setHeader('Cache-Control', 'no-store, max-age=0');
        res.status(404).type('text/plain; charset=utf-8').send('Not Found');
        return;
      }

      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
      res.setHeader('Pragma', 'no-cache');
      res.setHeader('Expires', '0');
      if (fs.existsSync(distIndexPath)) {
        res.sendFile(distIndexPath);
      } else {
        res
          .status(404)
          .type('text/plain; charset=utf-8')
          .send('Voice & Dub Forge build output (dist/) not found. Run npm run build.');
      }
    });
  }

  app.use((err: unknown, req: express.Request, res: express.Response, _next: express.NextFunction) => {
    const requestId = typeof res.locals?.requestId === 'string' ? res.locals.requestId : undefined;
    const isPayloadTooLarge =
      typeof err === 'object' && err !== null && (err as {type?: string}).type === 'entity.too.large';
    const isBadJson =
      typeof err === 'object' && err !== null && (err as {type?: string}).type === 'entity.parse.failed';
    const status = isPayloadTooLarge ? 413 : isBadJson ? 400 : 500;
    logEvent(status >= 500 ? 'error' : 'warn', 'unhandled_server_error', {
      requestId,
      method: req.method,
      path: req.path,
      status,
      errorName: err instanceof Error ? err.name : 'UnknownError',
    });
    if (res.headersSent) return;
    res.status(status).json({
      ok: false,
      error:
        status === 413
          ? 'Request payload too large.'
          : status === 400
          ? 'Invalid JSON payload.'
          : 'An unexpected server error occurred. Please try again.',
      requestId,
    });
  });

  httpServer.listen(PORT, '0.0.0.0', () => {
    logEvent('info', 'server_started', {port: PORT, prod: isProd});
  });
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename)) {
  startServer().catch((err) => {
    console.error('Failed to start Voice & Dub Forge server:', err);
    process.exit(1);
  });
}
