import { RIDE } from './config.js';
import { localTime } from './decide.js';
import { addToList, canReadList, deleteUnsubscribed, draft, isDraft, removeFromList, send, sendDraft } from './resend.js';

export const FROM = 'High Low Ride <ride@highlow.bike>';
const MAP = 'https://www.google.com/maps/search/?api=1&query=Duboce+Ave+%26+Steiner+St%2C+San+Francisco%2C+CA'; // same as the Meet card
const DAY = 86_400_000;
// How many people to move to Resend per run. Each takes two or three outside requests and three database queries,
// and Cloudflare's free plan allows 50 outside requests per run. Small enough to leave room for everything else.
const PER_RUN = 10;

const site = (env) => env.SITE ?? 'https://highlow.bike';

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

// Resend fills in the {{{…}}} parts for each person. If it can't fill in the rider, the link still opens the page.
export function rideEmail(env) {
  const meet = (park) => `Meet up at ${park} at 7:30 p.m., at Duboce and Steiner. Roll out at 8 p.m.`;
  const stop = '{{{RESEND_UNSUBSCRIBE_URL}}}';
  return {
    from: FROM, subject: 'Tonight we ride!',
    ...layout([
      'The High Low Ride is on!',
      { text: `${meet('Duboce Park')}\nMap: ${MAP}`, html: meet(`<a href="${MAP.replaceAll('&', '&amp;')}" style="color:inherit">Duboce Park</a>`) },
      'Bring lights and something to share.',
    ], ['RSVP now', `${site(env)}/going?rider={{{contact.rider|unknown}}}`], { text: `Unsubscribe: ${stop}`, html: `<a href="${stop}">Unsubscribe</a>` }),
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

const bytes = (text) => new TextEncoder().encode(text);
// Made from the Resend key, so there's no extra secret to look after. See "Email list" in the README for what changing that key breaks.
async function secretHash(env, text) {
  if (!env.RESEND_API_KEY) throw new Error('RESEND_API_KEY is not set');
  return new Uint8Array(await crypto.subtle.digest('SHA-256', bytes(`${env.RESEND_API_KEY}/${text}`)));
}
// Stands in for an address, without letting anyone work out whose it is.
const scramble = async (env, email) => [...await secretHash(env, `asked/${email}`)].map((b) => b.toString(16).padStart(2, '0')).join('');
const linkKey = async (env) => crypto.subtle.importKey('raw', await secretHash(env, 'confirm'), 'AES-GCM', false, ['encrypt', 'decrypt']);

// The confirm link carries the address, encrypted, so we don't have to save it while we wait for them.
async function makeToken(env, email, now) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = bytes(JSON.stringify({ email, until: now.getTime() + 7 * DAY }));
  const locked = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await linkKey(env), data));
  return btoa(String.fromCharCode(...iv, ...locked)).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
}
async function readToken(env, token, now) {
  const key = await linkKey(env);
  try {
    const all = Uint8Array.from(atob(token.replaceAll('-', '+').replaceAll('_', '/')), (c) => c.charCodeAt(0));
    const data = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: all.slice(0, 12) }, key, all.slice(12));
    const { email, until } = JSON.parse(new TextDecoder().decode(data));
    return now.getTime() < until ? email : null;
  } catch {
    return null; // not one of ours
  }
}

// The answer is the same whether or not an address is already on the list, so nobody can look people up.
export async function subscribe(env, input, now = new Date()) {
  const email = typeof input === 'string' ? input.trim().toLowerCase() : '';
  if (email.length > 254 || !/^[^\s@<>,;"]+@[^\s@<>,;"]+\.[^\s@<>,;".]+$/.test(email)) return 400;

  // At most one confirmation email per address per day. No row back means there's nothing to send.
  const who = await scramble(env, email);
  const row = await env.DB.prepare(
    `INSERT INTO confirmations (who, asked_at) VALUES (?, ?)
     ON CONFLICT(who) DO UPDATE SET asked_at = excluded.asked_at WHERE asked_at <= ?
     RETURNING who`,
  ).bind(who, now.toISOString(), new Date(now - DAY).toISOString()).first();
  if (!row) return 200;
  try {
    await send(env, confirmEmail(env, email, await makeToken(env, email, now)), `confirm/${who}/${now.getTime()}`);
    return 200;
  } catch (e) {
    console.error('Confirmation email failed:', e.message);
    await env.DB.prepare('DELETE FROM confirmations WHERE who = ?').bind(who).run(); // let them try again
    return 502;
  }
}

// Runs right after the decision check, every 10 minutes. Resend sends one email to everyone on the list.
export async function notify(env, now = new Date()) {
  const { date, hour } = localTime(now);
  if (hour >= RIDE.lastEmailHour) return;
  const riding = await env.DB.prepare('SELECT 1 FROM decisions WHERE date = ? AND ride = 1').bind(date).first();
  if (!riding) return;
  // Anyone not moved to Resend yet would miss it, and anyone leaving might still get it, so wait for them.
  // Don't wait for people Resend refuses.
  if (await env.DB.prepare('SELECT 1 FROM subscribers WHERE left_at IS NOT NULL OR (confirmed_at IS NOT NULL AND refused_at IS NULL)').first()) return;

  const saved = await env.DB.prepare('SELECT broadcast, sent_at FROM ride_emails WHERE date = ?').bind(date).first();
  if (saved?.sent_at) return;
  try {
    let id = saved?.broadcast;
    if (!id) {
      id = await draft(env, { ...rideEmail(env), name: `Ride ${date}` });
      // Saved before sending, so a retry finds this draft instead of making a second one.
      await env.DB.prepare('INSERT INTO ride_emails (date, broadcast) VALUES (?, ?)').bind(date, id).run();
    }
    // On a retry, the last try may have gone out even though we didn't hear back.
    if (!saved || await isDraft(env, id)) await sendDraft(env, id);
    await env.DB.prepare('UPDATE ride_emails SET sent_at = ? WHERE date = ?').bind(now.toISOString(), date).run();
  } catch (e) {
    console.error('Ride email failed, will retry:', e.message);
  }
}

// Whether Resend turned down this one address. Anything else would fail for everyone, and so would a bad key,
// which Resend also answers with 400.
const refused = async (env, e) => [400, 422].includes(e.status) && await canReadList(env);

// Moves the people who signed up before Resend kept the list, then deletes them here.
// Once subscribers is empty on the live site, this and everything else that reads it can go.
export async function moveToResend(env, now = new Date()) {
  // People who were refused go last, longest ago first, so they're tried again without delaying anyone.
  const { results } = await env.DB.prepare('SELECT email, token FROM subscribers WHERE confirmed_at IS NOT NULL AND left_at IS NULL ORDER BY refused_at LIMIT ?').bind(PER_RUN).all();
  for (const { email, token } of results) {
    try {
      const contact = await addToList(env, email);
      await env.DB.prepare('INSERT OR REPLACE INTO old_links (token, who, contact) VALUES (?, ?, ?)').bind(token, await scramble(env, email), contact).run();
      await env.DB.prepare('DELETE FROM subscribers WHERE token = ? AND left_at IS NULL').bind(token).run();
    } catch (e) {
      console.error('Moving a subscriber to Resend failed, will retry:', e.message);
      if (!await refused(env, e)) break; // one refused address shouldn't hold up the rest
      await env.DB.prepare('UPDATE subscribers SET refused_at = ? WHERE token = ?').bind(now.toISOString(), token).run();
    }
  }
  await removeLeavers(env);
}

// After the move, so it also catches someone who unsubscribed while they were being moved, or when we never heard back from Resend.
async function removeLeavers(env) {
  const { results } = await env.DB.prepare('SELECT email, token FROM subscribers WHERE left_at IS NOT NULL LIMIT 5').all();
  for (const { email, token } of results) {
    try {
      await removeFromList(env, email);
    } catch (e) {
      // If Resend refuses the address, it can't be on the list, so there's nothing to remove.
      if (!await refused(env, e)) return console.error('Removing someone who unsubscribed failed, will retry:', e.message);
    }
    await env.DB.prepare('DELETE FROM subscribers WHERE token = ?').bind(token).run();
  }
}

export async function tidy(env, now = new Date()) {
  await env.DB.prepare('DELETE FROM confirmations WHERE asked_at <= ?').bind(new Date(now - DAY).toISOString()).run();
  await env.DB.prepare('DELETE FROM subscribers WHERE confirmed_at IS NULL AND asked_at < ?').bind(new Date(now - 7 * DAY).toISOString()).run();
  if (localTime(now).hour !== 3) return; // the rest can wait for the night
  try {
    await deleteUnsubscribed(env);
  } catch (e) {
    console.error('Deleting unsubscribed people failed, will retry:', e.message);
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
  return action === 'unsubscribe' ? oldUnsubscribePage(env, token, method, now) : confirmPage(env, token, method, now);
}

async function confirmPage(env, token, method, now) {
  const waiting = token && await env.DB.prepare('SELECT email FROM subscribers WHERE token = ?').bind(token).first(); // from before the move
  const email = waiting?.email ?? (token && await readToken(env, token, now));
  if (!email) return page('That link has expired', 'Sign up again on the home page and we’ll send you a new one.', null, 404);
  if (method !== 'POST') return page('One last step', 'We’ll email you on the days the ride is on, and that’s it.', 'Confirm my email');
  let contact;
  try {
    contact = await addToList(env, email);
  } catch (e) {
    console.error('Adding someone to the list failed:', e.message);
    return page('That didn’t go through', 'Try again in a few minutes.', 'Confirm my email', 502);
  }
  // Point any unsubscribe link from before the move at their new contact.
  const who = await scramble(env, email);
  await env.DB.prepare('INSERT OR REPLACE INTO old_links (token, who, contact) SELECT token, ?, ? FROM subscribers WHERE email = ?').bind(who, contact, email).run();
  await env.DB.prepare('DELETE FROM subscribers WHERE email = ?').bind(email).run();
  await env.DB.prepare('UPDATE old_links SET contact = ? WHERE who = ?').bind(contact, who).run();
  return page('You’re on the list', 'We’ll email you when the ride is on.');
}

// Resend has its own unsubscribe page now. This one is for the links in emails sent before the move.
async function oldUnsubscribePage(env, token, method, now) {
  const find = (sql) => token && env.DB.prepare(sql).bind(token).first();
  const moved = await find('SELECT contact FROM old_links WHERE token = ?');
  const here = await find('SELECT 1 FROM subscribers WHERE token = ?');
  if ((moved || here) && method !== 'POST') return page('Stop the emails?', 'You won’t hear from us when the ride is on.', 'Unsubscribe');
  let removed = false;
  if (here) {
    // No ride email goes out until removeLeavers has dealt with this.
    removed = Boolean(await env.DB.prepare('UPDATE subscribers SET left_at = ? WHERE token = ? RETURNING token').bind(now.toISOString(), token).first());
  }
  // Also when the move finished in between, so the row was already gone.
  const contact = !removed && (await find('SELECT contact FROM old_links WHERE token = ?'))?.contact;
  try {
    // The row in old_links stays, so the link still works if they come back.
    if (contact) removed = await removeFromList(env, contact);
  } catch (e) {
    console.error('Unsubscribing failed:', e.message);
    return page('That didn’t go through', 'Try again in a few minutes.', 'Unsubscribe', 502);
  }
  // Only promise it when we took someone off. They may be on the list in a way this link doesn't know about.
  return removed ? page('You’re off the list', 'We won’t email you again. You can always check the site at 8 a.m.')
    : page('That link is out of date', 'You’re probably off the list already. If you still hear from us, use the link in our latest email.');
}
