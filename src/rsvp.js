import { localTime } from './decide.js';

// A rider is just an ID in a cookie: b- is a random one for this browser, s- is the one Resend keeps with an email subscriber.
// Subscribers get the same ID on every device where they open their email link, so they count once.
const YEAR = 365 * 86_400;
const riderIn = (request) => request.headers.get('Cookie')?.match(/(?:^|;\s*)rider=([bs]-[\w-]{1,64})(?:;|$)/)?.[1] ?? null;
const cookie = (request, rider) =>
  `rider=${rider}; Path=/; Max-Age=${YEAR}; HttpOnly; SameSite=Lax${new URL(request.url).protocol === 'https:' ? '; Secure' : ''}`;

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
  const id = new URL(request.url).searchParams.get('rider');
  if (/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(id)) {
    const { date } = localTime(now);
    const rider = `s-${id}`;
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

// Deletes past RSVPs, keeping only how many there were. Both happen or neither does, so a failure can't lose a count.
// It adds to the saved count because an RSVP sent right at midnight can land after the first delete.
export const forget = (db, now = new Date()) => {
  const { date } = localTime(now);
  return db.batch([
    db.prepare(
      `INSERT INTO ride_counts (date, going) SELECT date, COUNT(*) FROM rsvps WHERE date < ? GROUP BY date
       ON CONFLICT(date) DO UPDATE SET going = going + excluded.going`,
    ).bind(date),
    db.prepare('DELETE FROM rsvps WHERE date < ?').bind(date),
  ]);
};
