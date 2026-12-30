import { localTime } from './decide.js';

// A rider is just an ID in a cookie: b- is a random one for this browser, s- belongs to an email subscriber.
// Subscribers get the same ID on every device where they open their email link, so they count once.
const YEAR = 365 * 86_400;
const riderIn = (request) => request.headers.get('Cookie')?.match(/(?:^|;\s*)rider=([bs]-[\w-]{1,64})(?:;|$)/)?.[1] ?? null;
const cookie = (request, rider) =>
  `rider=${rider}; Path=/; Max-Age=${YEAR}; HttpOnly; SameSite=Lax${new URL(request.url).protocol === 'https:' ? '; Secure' : ''}`;

// Hashed, so neither the cookie nor the RSVP holds the secret that can unsubscribe them.
async function subscriberId(token) {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`rsvp/${token}`));
  return `s-${[...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, '0')).join('')}`;
}

const add = (db, date, rider) => db.prepare('INSERT INTO rsvps (date, rider) VALUES (?, ?) ON CONFLICT DO NOTHING').bind(date, rider).run();
const remove = (db, date, rider) => db.prepare('DELETE FROM rsvps WHERE date = ? AND rider = ?').bind(date, rider).run();

async function count(db, date, rider) {
  const row = await db.prepare('SELECT COUNT(*) AS going, MAX(rider = ?) AS mine FROM rsvps WHERE date = ?').bind(rider ?? '', date).first();
  return { going: row.going, imGoing: row.mine === 1 };
}

export const rsvps = (db, request, now = new Date()) => count(db, localTime(now).date, riderIn(request));

// The RSVP button. It only works on a day the ride is on.
export async function rsvp(db, request, now = new Date()) {
  const body = await request.json().catch(() => null);
  if (typeof body?.going !== 'boolean') return Response.json({ ok: false }, { status: 400 });
  const { date } = localTime(now);
  const riding = await db.prepare('SELECT 1 FROM decisions WHERE date = ? AND ride = 1').bind(date).first();
  if (!riding) return Response.json({ ok: false }, { status: 409 });
  const rider = riderIn(request) ?? `b-${crypto.randomUUID()}`;
  await (body.going ? add : remove)(db, date, rider);
  return Response.json(await count(db, date, rider), { headers: { 'Cache-Control': 'no-store', 'Set-Cookie': cookie(request, rider) } });
}

// The link in the ride email. It says who they are and goes to the home page, where they press the button.
// It never RSVPs for them, because mail scanners open links on their own.
export async function goingLink(db, request, now = new Date()) {
  const headers = new Headers({ Location: '/', 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' });
  const token = new URL(request.url).searchParams.get('token');
  const known = token && await db.prepare('SELECT 1 FROM subscribers WHERE token = ?').bind(token).first();
  if (known) {
    const { date } = localTime(now);
    const rider = await subscriberId(token);
    const before = riderIn(request);
    // If this browser already RSVP'd without the link, that was them, so move it over instead of counting them twice.
    if (before?.startsWith('b-') && (await count(db, date, before)).imGoing) {
      await add(db, date, rider);
      await remove(db, date, before);
    }
    headers.set('Set-Cookie', cookie(request, rider));
  }
  return new Response(null, { status: 302, headers });
}

export const forget = (db, now = new Date()) => db.prepare('DELETE FROM rsvps WHERE date < ?').bind(localTime(now).date).run();
