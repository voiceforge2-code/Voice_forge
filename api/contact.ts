import type {IncomingMessage, ServerResponse} from 'http';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const SUPPORT_EMAIL = 'support@voice-forge.in';

export interface ContactDeliveryResult {
  status: number;
  body: {
    ok: boolean;
    emailServiceConfigured?: boolean;
    mailtoUrl?: string;
    notice?: string;
    error?: string;
  };
}

export async function deliverContactInquiry(rawBody: unknown): Promise<ContactDeliveryResult> {
  let body: {name?: unknown; email?: unknown; message?: unknown} = {};
  if (typeof rawBody === 'string') {
    try {
      const parsed = JSON.parse(rawBody);
      if (parsed && typeof parsed === 'object') body = parsed as typeof body;
    } catch {
      body = {};
    }
  } else if (rawBody && typeof rawBody === 'object') {
    body = rawBody as typeof body;
  }

  const name = typeof body.name === 'string' ? body.name.trim() : '';
  const email = typeof body.email === 'string' ? body.email.trim() : '';
  const message = typeof body.message === 'string' ? body.message.trim() : '';

  if (name.length < 2 || name.length > 100) {
    return {status: 400, body: {ok: false, error: 'Please provide your name (2–100 characters).'}};
  }
  if (!EMAIL_REGEX.test(email) || email.length > 160) {
    return {status: 400, body: {ok: false, error: 'Please provide a valid email address.'}};
  }
  if (message.length < 10 || message.length > 2500) {
    return {status: 400, body: {ok: false, error: 'Message must be between 10 and 2500 characters.'}};
  }

  const subject = `Voice & Dub Forge Support Inquiry from ${name}`;
  const mailtoUrl = `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(
    subject,
  )}&body=${encodeURIComponent(`${message}\n\nReply to: ${email}`)}`;

  const resendApiKey = (process.env.RESEND_API_KEY || '').trim();
  if (!resendApiKey) {
    return {
      status: 503,
      body: {
        ok: false,
        emailServiceConfigured: false,
        mailtoUrl,
        error:
          'Automated contact email delivery is not configured yet. Please email support@voice-forge.in directly using the link below.',
      },
    };
  }

  const fromAddress =
    (process.env.RESEND_FROM_EMAIL || '').trim() || `Voice & Dub Forge <${SUPPORT_EMAIL}>`;

  try {
    const resendRes = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {Authorization: `Bearer ${resendApiKey}`, 'Content-Type': 'application/json'},
      body: JSON.stringify({
        from: fromAddress,
        to: [SUPPORT_EMAIL],
        reply_to: email,
        subject,
        text: `Name: ${name}\nReply-To: ${email}\n\n${message}`,
      }),
      signal: AbortSignal.timeout(10000),
    });
    if (!resendRes.ok) {
      return {
        status: 502,
        body: {
          ok: false,
          emailServiceConfigured: true,
          mailtoUrl,
          error:
            'Could not send message through email provider right now. Please email support@voice-forge.in directly using the link below.',
        },
      };
    }
    return {
      status: 200,
      body: {ok: true, emailServiceConfigured: true, notice: `Your message has been sent to ${SUPPORT_EMAIL}!`},
    };
  } catch {
    return {
      status: 502,
      body: {
        ok: false,
        emailServiceConfigured: true,
        mailtoUrl,
        error:
          'Email delivery timed out or failed. Please email support@voice-forge.in directly using the link below.',
      },
    };
  }
}

export default async function handler(req: IncomingMessage & {body?: unknown}, res: ServerResponse) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') {
    res.statusCode = 405;
    res.end(JSON.stringify({ok: false, error: 'Method not allowed'}));
    return;
  }
  const result = await deliverContactInquiry(req.body);
  res.statusCode = result.status;
  res.end(JSON.stringify(result.body));
}
