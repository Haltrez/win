import { NextRequest } from 'next/server';

/**
 * Newsletter signup → MailerLite (double opt-in is set on the MailerLite group, so only confirmed addresses count).
 * Stores the page the visitor signed up from and their country so exclusive-code emails can respect geo rules.
 * Needs MAILERLITE_API_KEY (and optionally MAILERLITE_GROUP_ID) in the environment.
 */
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export async function POST(req: NextRequest) {
  const key = process.env.MAILERLITE_API_KEY;
  if (!key) return Response.json({ ok: false, error: 'not-configured' }, { status: 503 });
  let body: { email?: string; source?: string; website?: string };
  try { body = await req.json(); } catch { return Response.json({ ok: false, error: 'bad-request' }, { status: 400 }); }
  if (body.website) return Response.json({ ok: true }); // honeypot filled by a bot: pretend success
  const email = (body.email ?? '').trim().toLowerCase();
  if (!EMAIL.test(email) || email.length > 254) return Response.json({ ok: false, error: 'invalid-email' }, { status: 400 });
  const country = (req.cookies.get('geo')?.value ?? req.headers.get('x-vercel-ip-country') ?? '').split('-')[0].toUpperCase();
  const source = String(body.source ?? '').slice(0, 120);
  const payload: Record<string, unknown> = {
    email,
    fields: { country, signup_page: source },
    status: 'unconfirmed',
    ...(process.env.MAILERLITE_GROUP_ID ? { groups: [process.env.MAILERLITE_GROUP_ID] } : {}),
  };
  const r = await fetch('https://connect.mailerlite.com/api/subscribers', {
    method: 'POST',
    headers: { 'content-type': 'application/json', accept: 'application/json', authorization: `Bearer ${key}` },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(8000),
  }).catch(() => null);
  if (!r || (r.status !== 200 && r.status !== 201)) return Response.json({ ok: false, error: 'upstream' }, { status: 502 });
  return Response.json({ ok: true });
}
