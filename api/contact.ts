import type {IncomingMessage, ServerResponse} from 'http';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

interface VercelLikeRequest extends IncomingMessage {
  body?: unknown;
}

export default async function handler(req: VercelLikeRequest, res: ServerResponse) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');

  if (req.method !== 'POST') {
    res.statusCode = 405;
    res.end(JSON.stringify({ok: false, error: 'Method not allowed'}));
    return;
  }

  let body: {name?: unknown; email?: unknown; message?: unknown} = {};
  if (req.body && typeof req.body === 'object') {
    body = req.body as {name?: unknown; email?: unknown; message?: unknown};
  }

  const name = typeof body.name === 'string' ? body.name.trim() : '';
  const email = typeof body.email === 'string' ? body.email.trim() : '';
  const message = typeof body.message === 'string' ? body.message.trim() : '';

  if (name.length < 2 || name.length > 100) {
    res.statusCode = 400;
    res.end(JSON.stringify({ok: false, error: 'Please provide your name (2–100 characters).'}));
    return;
  }
  if (!EMAIL_REGEX.test(email) || email.length > 160) {
    res.statusCode = 400;
    res.end(JSON.stringify({ok: false, error: 'Please provide a valid email address.'}));
    return;
  }
  if (message.length < 10 || message.length > 2500) {
    res.statusCode = 400;
    res.end(JSON.stringify({ok: false, error: 'Message must be between 10 and 2500 characters.'}));
    return;
  }

  // Honest response: no transactional email provider / database is connected yet.
  const mailtoUrl = `mailto:support@voice-forge.in?subject=${encodeURIComponent(
    `Voice & Dub Forge Support Inquiry from ${name}`,
  )}&body=${encodeURIComponent(`${message}\n\nReply to: ${email}`)}`;

  res.statusCode = 503;
  res.end(
    JSON.stringify({
      ok: false,
      emailServiceConfigured: false,
      mailtoUrl,
      error:
        'Automated contact email delivery is not configured yet. Please email support@voice-forge.in directly using the link below.',
    }),
  );
}
