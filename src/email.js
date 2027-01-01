import { RIDE } from './config.js';
import { localTime } from './decide.js';

export const FROM = 'High Low Ride <ride@highlow.bike>';
const MAP = 'https://www.google.com/maps/search/?api=1&query=Duboce+Ave+%26+Steiner+St%2C+San+Francisco%2C+CA'; // same as the Meet card
const DAY = 86_400_000;
// Cloudflare's free plan allows 50 outside requests per run, and the forecast and Instagram use up to 15 of them.
const PER_RUN = 30;

const site = (env) => env.SITE ?? 'https://highlow.bike';

async function resend(env, email, key) {
  if (!env.RESEND_API_KEY) throw new Error('RESEND_API_KEY is not set');
  const r = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    // Resend ignores a repeat of the same key for 24 hours, so a retry can't send twice.
    headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json', 'Idempotency-Key': key },
    body: JSON.stringify(email),
    signal: AbortSignal.timeout(15000),
  });
  if (!r.ok) throw Object.assign(new Error(`Resend answered ${r.status}`), { status: r.status });
}
// Local dev and tests swap in their own env.SEND, so they never send real email.
export const send = (env, email, key) => (env.SEND ?? resend)(env, email, key);

// A line is a string, or { text, html } when the two versions differ.
const layout = (lines, [label, url], foot) => ({
  text: `${lines.map((l) => l.text ?? l).join('\n\n')}\n\n${label}: ${url}\n\n${foot.text}`,
  html: `<div style="max-width:480px;font:17px/1.5 system-ui,sans-serif;color:#331631">${lines.map((l) => `<p>${l.html ?? l}</p>`).join('')}<p><a href="${url}" style="display:inline-block;padding:12px 20px;border-radius:10px;background:#331631;color:#fff;font-weight:700;text-decoration:none">${label}</a></p><p style="font-size:14px">${foot.html}</p></div>`,
});

export function confirmEmail(env, to, token) {
  const ignore = 'If you didn’t sign up, ignore this and you won’t hear from us again.';
  return {
    from: FROM, to, subject: 'Confirm your High Low Ride emails',
    ...layout(['You asked for an email when the High Low Ride is on. Confirm your email address to get notified for the next ride.'],
      ['Confirm my email', `${site(env)}/confirm?token=${token}`], { text: ignore, html: ignore }),
  };
}

export function rideEmail(env, to, token) {
  const meet = (park) => `Meet up at ${park} at 7:30 p.m., at Duboce and Steiner. Roll out at 8 p.m.`;
  const stop = `${site(env)}/unsubscribe?token=${token}`;
  return {
    from: FROM, to, subject: 'Tonight we ride!',
    ...layout([
      'The High Low Ride is on!',
      { text: `${meet('Duboce Park')}\nMap: ${MAP}`, html: meet(`<a href="${MAP.replaceAll('&', '&amp;')}" style="color:inherit">Duboce Park</a>`) },
      'Bring lights and something to share.',
    ], ['RSVP now', `${site(env)}/going?token=${token}`], { text: `Unsubscribe: ${stop}`, html: `<a href="${stop}">Unsubscribe</a>` }),
    headers: { 'List-Unsubscribe': `<${stop}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' },
  };
}

// Cloudflare Turnstile, the CAPTCHA on the signup form. If it can't be checked, the answer is no.
export async function isHuman(env, token) {
  if (!env.TURNSTILE_SECRET_KEY) console.error('TURNSTILE_SECRET_KEY is not set');
  if (!env.TURNSTILE_SECRET_KEY || typeof token !== 'string' || !token || token.length > 2048) return false;
  try {
    const r = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ secret: env.TURNSTILE_SECRET_KEY, response: token }),
      signal: AbortSignal.timeout(10000),
    });
    return (await r.json()).success === true;
  } catch (e) {
    console.error('CAPTCHA check failed:', e.message);
    return false;
  }
}

// The answer is the same whether or not an address is already on the list, so nobody can look people up.
export async function subscribe(env, input, now = new Date()) {
  const email = typeof input === 'string' ? input.trim().toLowerCase() : '';
  if (email.length > 254 || !/^[^\s@<>,;"]+@[^\s@<>,;"]+\.[^\s@<>,;".]+$/.test(email)) return 400;
  const dayAgo = new Date(now - DAY).toISOString();

  // At most one confirmation email per address per day. No row back means there's nothing to send.
  const row = await env.DB.prepare(
    `INSERT INTO subscribers (email, token, asked_at) VALUES (?, ?, ?)
     ON CONFLICT(email) DO UPDATE SET asked_at = excluded.asked_at WHERE confirmed_at IS NULL AND asked_at <= ?
     RETURNING token`,
  ).bind(email, crypto.randomUUID(), now.toISOString(), dayAgo).first();
  if (!row) return 200;
  try {
    await send(env, confirmEmail(env, email, row.token), `confirm/${row.token}/${now.getTime()}`);
    return 200;
  } catch (e) {
    console.error('Confirmation email failed:', e.message);
    await env.DB.prepare("UPDATE subscribers SET asked_at = '' WHERE token = ?").bind(row.token).run(); // let them try again
    return 502;
  }
}

// Runs right after the decision check, every 10 minutes. Anyone missed is picked up on the next run.
export async function notify(env, now = new Date()) {
  await env.DB.prepare('DELETE FROM subscribers WHERE confirmed_at IS NULL AND asked_at < ?')
    .bind(new Date(now - 7 * DAY).toISOString()).run();

  const { date, hour } = localTime(now);
  if (hour >= RIDE.lastEmailHour) return;
  const riding = await env.DB.prepare('SELECT 1 FROM decisions WHERE date = ? AND ride = 1').bind(date).first();
  if (!riding) return;
  const { results } = await env.DB.prepare(
    'SELECT email, token FROM subscribers WHERE confirmed_at IS NOT NULL AND (emailed_for IS NULL OR emailed_for <> ?) ORDER BY confirmed_at LIMIT ?',
  ).bind(date, PER_RUN).all();

  const sent = [];
  for (const { email, token } of results) {
    try {
      await send(env, rideEmail(env, email, token), `ride/${date}/${token}`);
      sent.push(token);
    } catch (e) {
      console.error('Ride email failed, will retry:', e.message);
      // One rejected address shouldn't hold up the rest. Anything else would fail for everyone.
      if (![400, 422].includes(e.status)) break;
    }
  }
  if (sent.length) {
    await env.DB.prepare('UPDATE subscribers SET emailed_for = ? WHERE token IN (SELECT value FROM json_each(?))')
      .bind(date, JSON.stringify(sent)).run();
  }
}

const page = (title, body, button, status = 200) => new Response(`<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="robots" content="noindex">
<title>${title} | High Low Ride</title>
<link href="https://fonts.googleapis.com/css2?family=Caprasimo&family=Figtree:wght@400;600;700&display=swap" rel="stylesheet">
<link rel="stylesheet" href="/style.css">
</head>
<body class="plain">
<section>
  <h1>${title}</h1>
  <p>${body}</p>
  ${button ? `<form method="post"><button>${button}</button></form>` : '<p><a href="/">See the forecast</a></p>'}
</section>
</body>
</html>
`, { status, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' } });

// Opening a link only shows a button, because mail scanners open links on their own.
export async function linkPage(env, action, token, method, now = new Date()) {
  const row = token && await env.DB.prepare('SELECT confirmed_at FROM subscribers WHERE token = ?').bind(token).first();
  if (action === 'unsubscribe') {
    if (row && method !== 'POST') return page('Stop the emails?', 'You won’t hear from us when the ride is on.', 'Unsubscribe');
    if (row) await env.DB.prepare('DELETE FROM subscribers WHERE token = ?').bind(token).run();
    return page('You’re off the list', 'We won’t email you again. You can always check the site at 8 a.m.');
  }
  if (!row) return page('That link has expired', 'Sign up again on the home page and we’ll send you a new one.', null, 404);
  if (!row.confirmed_at && method !== 'POST') return page('One last step', 'We’ll email you on the days the ride is on, and that’s it.', 'Confirm my email');
  await env.DB.prepare('UPDATE subscribers SET confirmed_at = COALESCE(confirmed_at, ?) WHERE token = ?').bind(now.toISOString(), token).run();
  return page('You’re on the list', 'We’ll email you when the ride is on.');
}
