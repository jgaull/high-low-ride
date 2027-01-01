import test from 'node:test';
import assert from 'node:assert/strict';
import { localDb } from '../local-db.mjs';
import { forget, goingLink, rsvp, rsvps } from '../src/rsvp.js';
import { rideEmail } from '../src/email.js';
import worker from '../src/worker.js';

const A = '0f8fad5b-d9cb-469f-a165-70867728950e';
const B = '7c9e6679-7425-40de-944b-e07fc1f90ae7';
const now = new Date('2026-09-04T18:00:00Z');
async function setup(ride = 1) {
  const db = localDb();
  await db.prepare('INSERT INTO decisions VALUES (?, ?, 61, 0, 5, ?)').bind('2026-09-04', ride, now.toISOString()).run();
  return db;
}
// A browser that keeps its cookie between requests.
function browser(db) {
  let cookie = null;
  const ask = async (handler, path, body) => {
    const r = await handler(db, new Request(`https://test${path}`, {
      method: body ? 'POST' : 'GET', headers: cookie ? { Cookie: `other=1; ${cookie}` } : {}, body: body && JSON.stringify(body),
    }), now);
    if (r instanceof Response && r.headers.has('Set-Cookie')) cookie = r.headers.get('Set-Cookie').split(';')[0];
    return r;
  };
  return {
    press: async (going = true) => (await ask(rsvp, '/api/rsvp', { going })).json(),
    link: (rider) => ask(goingLink, `/going?rider=${rider}`),
    see: () => ask(rsvps, '/api/status'),
  };
}

test('one browser counts once and can take it back', async () => {
  const db = await setup();
  const [a, b] = [browser(db), browser(db)];
  assert.deepEqual(await a.see(), { going: 0, imGoing: false });
  await a.press();
  assert.deepEqual(await a.press(), { going: 1, imGoing: true });
  assert.deepEqual(await b.see(), { going: 1, imGoing: false });
  assert.deepEqual(await b.press(), { going: 2, imGoing: true });
  assert.deepEqual(await a.press(false), { going: 1, imGoing: false });
});
test('the email link does not RSVP, but counts one person once across devices', async () => {
  const db = await setup();
  const [phone, laptop] = [browser(db), browser(db)];
  const r = await phone.link(A);
  assert.deepEqual([r.status, r.headers.get('Location')], [302, '/']);
  assert.deepEqual(await phone.see(), { going: 0, imGoing: false });
  await phone.press();
  await laptop.link(A);
  assert.deepEqual(await laptop.see(), { going: 1, imGoing: true });
  assert.deepEqual(await laptop.press(), { going: 1, imGoing: true });
});
test('opening the email link after an RSVP merges the two', async () => {
  const db = await setup();
  const a = browser(db);
  await a.press();
  await a.link(A);
  assert.deepEqual(await a.see(), { going: 1, imGoing: true });
  // A second subscriber on a shared computer is someone else.
  await a.link(B);
  assert.deepEqual(await a.see(), { going: 1, imGoing: false });
  assert.deepEqual(await a.press(), { going: 2, imGoing: true });
});
test('a link without a real ID just opens the page', async () => {
  const db = await setup();
  // The last one is what's left if Resend doesn't fill in the ID.
  for (const bad of ['', 'nope', `${A}; Domain=x`, 'unknown', '{{{contact.rider|unknown}}}']) {
    const r = await browser(db).link(encodeURIComponent(bad));
    assert.deepEqual([r.status, r.headers.get('Location'), r.headers.get('Set-Cookie')], [302, '/', null]);
  }
});
test('no RSVPs without a ride, or with a bad request', async () => {
  const db = await setup(0);
  const post = (body) => rsvp(db, new Request('https://test/api/rsvp', { method: 'POST', body }), now);
  assert.equal((await post('{"going":true}')).status, 409);
  for (const bad of ['', 'null', '{"going":"yes"}']) assert.equal((await post(bad)).status, 400);
});
test('RSVPs are deleted the next day in San Francisco', async () => {
  const db = await setup();
  const a = browser(db);
  await a.press();
  await forget(db, new Date('2026-09-05T06:59:00Z'));
  assert.equal((await a.see()).going, 1);
  await forget(db, new Date('2026-09-05T07:00:00Z'));
  assert.equal((await a.see()).going, 0);
});
test('only the number of RSVPs is kept after they are deleted', async () => {
  const db = await setup();
  const saved = async () => (await db.prepare('SELECT * FROM ride_counts').all()).results.map((r) => ({ ...r }));
  const [a, b, c] = [browser(db), browser(db), browser(db)];
  for (const x of [a, b, c]) await x.press();
  await c.press(false);
  await forget(db, now);
  assert.deepEqual(await saved(), []); // not while people can still change their minds
  const nextDay = new Date('2026-09-05T07:00:00Z');
  await forget(db, nextDay);
  await forget(db, nextDay); // runs every 10 minutes, and must not count them again or reset the count
  assert.deepEqual(await saved(), [{ date: '2026-09-04', going: 2 }]);
  await c.press(); // sent just before midnight, saved just after the delete
  await forget(db, nextDay);
  assert.deepEqual(await saved(), [{ date: '2026-09-04', going: 3 }]);
});
test('RSVPs are not deleted if their number could not be saved', async () => {
  const db = await setup();
  const a = browser(db);
  await a.press();
  await db.prepare('DROP TABLE ride_counts').run();
  await assert.rejects(forget(db, new Date('2026-09-05T07:00:00Z')));
  assert.equal((await a.see()).going, 1);
});
test('the site and the ride email are connected to it', async () => {
  const env = { DB: await setup(), SITE: 'https://test' };
  const link = rideEmail(env).text.match(/https:\/\/test\/going\S+/)[0].replace('{{{contact.rider|unknown}}}', A);
  const r = await worker.fetch(new Request(link), env);
  assert.match(r.headers.get('Set-Cookie'), /^rider=s-[0-9a-f-]{36};.*HttpOnly.*Secure/);
  const s = await (await worker.fetch(new Request('https://test/api/status'), env)).json();
  assert.deepEqual([s.going, s.imGoing], [0, false]);
});
