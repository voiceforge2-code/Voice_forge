import 'dotenv/config';
import {GoogleGenAI} from '@google/genai';
import express from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import {fileURLToPath} from 'url';
import {
  getMultimodalModelCandidates,
  getTextModelCandidates,
  isGemini4SeriesModel,
  isModelFallbackError,
} from './src/config/geminiModels.ts';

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
  "connect-src 'self' https://generativelanguage.googleapis.com https://api.anthropic.com https://api.openai.com https://openrouter.ai https://api.groq.com https: http: ws: wss: data: blob:",
  "worker-src 'self' blob: data:",
  "child-src 'self' blob:",
  "frame-src 'self' blob: data: https:",
  "object-src 'none'",
  "base-uri 'self'",
  "frame-ancestors *",
].join('; ');

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({limit: '25mb'}));

  app.use((_req, res, next) => {
    res.setHeader('Content-Security-Policy', CSP_HEADER);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'microphone=(self), autoplay=(self)');
    next();
  });

  const sharedProxyEnabled =
    Boolean(process.env.GEMINI_API_KEY?.trim()) &&
    process.env.ENABLE_SHARED_GEMINI_PROXY !== 'false';

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      service: 'voiceforge',
      domain: 'voice-forge.in',
      sharedGeminiProxy: sharedProxyEnabled,
    });
  });

  app.get(['/auth/callback', '/auth/callback/'], (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.type('text/html; charset=utf-8').send(`<!doctype html>
<html>
  <head><meta charset="utf-8"><title>VoiceForge OAuth Verification</title></head>
  <body style="background:#05070e;color:#fff;font-family:sans-serif;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0;">
    <p>Authentication response received. Returning to VoiceForge...</p>
    <script>
      if (window.opener) {
        window.opener.postMessage({ type: 'OAUTH_AUTH_CALLBACK', search: window.location.search, hash: window.location.hash }, '*');
        window.close();
      } else {
        window.location.href = '/';
      }
    </script>
  </body>
</html>`);
  });

  app.post('/api/contact', (req, res) => {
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

    const inquiryId = `vf-inq-${Date.now().toString(36)}`;
    const receivedAt = new Date().toISOString();
    console.info(
      `[VoiceForge Contact] ${inquiryId} received at ${receivedAt} (msgLength=${message.length})`,
    );

    res.status(201).json({
      ok: true,
      id: inquiryId,
      receivedAt,
      notice: `Inquiry ${inquiryId} received by VoiceForge Studio support (support@voice-forge.in).`,
    });
  });

  app.post('/api/gemini/generate', async (req, res) => {
    if (!sharedProxyEnabled || !process.env.GEMINI_API_KEY) {
      res.status(403).json({
        error:
          'Shared server proxy is disabled on this deployment. Add your personal Gemini API key (BYOK) in Settings.',
      });
      return;
    }

    const {model, contents, config} = (req.body || {}) as {
      model?: string;
      contents?: unknown;
      config?: unknown;
    };
    if (!contents) {
      res.status(400).json({error: 'Missing Gemini request contents.'});
      return;
    }

    try {
      const hasInlineMedia =
        typeof contents === 'object' &&
        contents !== null &&
        JSON.stringify(contents).includes('"inlineData"');
      const candidates = hasInlineMedia
        ? getMultimodalModelCandidates(model)
        : getTextModelCandidates(model);

      const ai = new GoogleGenAI({
        apiKey: process.env.GEMINI_API_KEY,
        apiVersion: 'v1beta',
        httpOptions: {headers: {'User-Agent': 'aistudio-build'}},
      });

      let lastErr: unknown;
      for (let i = 0; i < candidates.length; i++) {
        const candidateModel = candidates[i];
        const sanitizedConfig =
          config && typeof config === 'object' && isGemini4SeriesModel(candidateModel)
            ? (() => {
                const copy = {...(config as Record<string, unknown>)};
                delete copy.temperature;
                delete copy.topP;
                delete copy.topK;
                delete copy.candidateCount;
                return copy;
              })()
            : config;
        try {
          const response = await ai.models.generateContent({
            model: candidateModel,
            contents: contents as never,
            config: sanitizedConfig as never,
          });
          res.json({
            text: response.text,
            candidates: response.candidates,
            modelUsed: candidateModel,
          });
          return;
        } catch (err) {
          lastErr = err;
          if (i === candidates.length - 1 || !isModelFallbackError(err)) {
            throw err;
          }
        }
      }
      throw lastErr;
    } catch (err) {
      res.status(502).json({
        error: err instanceof Error ? err.message : 'Shared Gemini proxy call failed.',
      });
    }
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
    res.json({ok: true, service: 'voiceforge', status: 'healthy'});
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
        res.status(404).type('text/plain; charset=utf-8').send(`Not Found: ${reqPath}`);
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
          .send('VoiceForge build output (dist/) not found. Run npm run build.');
      }
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`VoiceForge Studio server listening on http://0.0.0.0:${PORT} (prod=${isProd})`);
  });
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename)) {
  startServer().catch((err) => {
    console.error('Failed to start VoiceForge server:', err);
    process.exit(1);
  });
}
