import test from 'node:test';
import assert from 'node:assert/strict';
import { localDb } from '../local-db.mjs';
import { isHuman, linkPage, notify, subscribe } from '../src/email.js';

const at = (t) => new Date(`2026-09-04T${t}:00Z`); // 15:00Z is 8 a.m.
function setup() {
  const out = [];
  const env = { DB: localDb(), SITE: 'https://test', SEND: async (_e, email, key) => { out.push({ ...email, key }); } };
  return { env, out };
}
const tokenIn = (email) => email.text.match(/token=([\w-]+)/)[1];
const decide = (env, ride) => env.DB.prepare('INSERT INTO decisions VALUES (?, ?, 61, 0, 5, ?)').bind('2026-09-04', ride, at('15:00').toISOString()).run();
async function join(env, out, email) {
  await subscribe(env, email, at('10:00'));
  const token = tokenIn(out.pop());
  await linkPage(env, 'confirm', token, 'POST', at('10:01'));
  return token;
}

test('only confirmed people are emailed, once, and only on a ride day', async () => {
  const { env, out } = setup();
  await join(env, out, ' Rider@Example.com ');
  await subscribe(env, 'unconfirmed@example.com', at('10:00'));
  out.length = 0;
  await notify(env, at('15:00'));
  assert.equal(out.length, 0); // no call yet
  await decide(env, 1);
  await notify(env, at('15:00'));
  await notify(env, at('15:10'));
  assert.deepEqual(out.map((e) => [e.to, e.subject]), [['rider@example.com', 'Tonight we ride!']]);
  assert.match(out[0].headers['List-Unsubscribe'], /^<https:\/\/test\/unsubscribe\?token=/);
});
test('no email when the ride is off or it is too late', async () => {
  for (const [ride, now] of [[0, at('15:00')], [1, new Date('2026-09-05T02:00:00Z')]]) {
    const { env, out } = setup();
    await join(env, out, 'a@example.com');
    await decide(env, ride);
    await notify(env, now);
    assert.equal(out.length, 0);
  }
});
test('opening a link changes nothing until the button is pressed', async () => {
  const { env, out } = setup();
  await subscribe(env, 'a@example.com', at('10:00'));
  const token = tokenIn(out.pop());
  await decide(env, 1);
  await linkPage(env, 'confirm', token, 'GET', at('10:01'));
  await notify(env, at('15:00'));
  assert.equal(out.length, 0);
  await linkPage(env, 'confirm', token, 'POST', at('15:01'));
  await linkPage(env, 'unsubscribe', token, 'GET');
  await notify(env, at('15:10'));
  assert.equal(out.length, 1);
});
test('unsubscribing deletes the address', async () => {
  const { env, out } = setup();
  const token = await join(env, out, 'a@example.com');
  await linkPage(env, 'unsubscribe', token, 'POST');
  assert.equal((await env.DB.prepare('SELECT COUNT(*) AS n FROM subscribers').first()).n, 0);
  assert.equal((await linkPage(env, 'confirm', token, 'POST')).status, 404);
});
test('a failed send is retried with the same key, without repeating the others', async () => {
  const { env, out } = setup();
  for (const n of ['a', 'b', 'c']) await join(env, out, `${n}@example.com`);
  await decide(env, 1);
  const keys = [];
  let failed = false;
  env.SEND = async (_e, email, key) => {
    keys.push(key);
    if (email.to === 'b@example.com' && !failed) { failed = true; throw new Error('timeout'); }
    out.push(email);
  };
  await notify(env, at('15:00'));
  await notify(env, at('15:10'));
  assert.deepEqual(out.map((e) => e.to).sort(), ['a@example.com', 'b@example.com', 'c@example.com']);
  assert.equal(keys.length, 4);
  assert.equal(new Set(keys).size, 3);
});
test('a long list goes out over several runs', async () => {
  const { env, out } = setup();
  for (let i = 0; i < 90; i++) {
    await env.DB.prepare('INSERT INTO subscribers VALUES (?, ?, ?, ?, NULL)').bind(`${i}@example.com`, `t${i}`, '2026-08-01', '2026-08-01').run();
  }
  await decide(env, 1);
  for (const t of ['15:00', '15:10', '15:20', '15:30']) await notify(env, at(t));
  assert.equal(new Set(out.map((e) => e.to)).size, 90);
  assert.equal(out.length, 90);
});
test('signing up again looks the same and sends nothing extra that day', async () => {
  const { env, out } = setup();
  assert.equal(await subscribe(env, 'a@example.com', at('10:00')), 200);
  assert.equal(await subscribe(env, 'a@example.com', at('11:00')), 200);
  assert.equal(out.length, 1);
  const token = tokenIn(out[0]);
  assert.equal(await subscribe(env, 'a@example.com', new Date('2026-09-05T11:00:00Z')), 200);
  assert.equal(tokenIn(out[1]), token); // the first link still works
  await linkPage(env, 'confirm', token, 'POST');
  assert.equal(await subscribe(env, 'a@example.com', new Date('2026-09-07T11:00:00Z')), 200);
  assert.equal(out.length, 2);
});
test('bad addresses are refused and failures can be retried', async () => {
  const { env, out } = setup();
  for (const bad of ['', 'nope', 'a@b', 'a@b.com, c@d.com', null, { a: 1 }]) assert.equal(await subscribe(env, bad), 400);
  const good = env.SEND;
  env.SEND = async () => { throw new Error('down'); };
  assert.equal(await subscribe(env, 'a@example.com', at('10:00')), 502);
  env.SEND = good;
  assert.equal(await subscribe(env, 'a@example.com', at('10:01')), 200);
  assert.equal(out.length, 1);
});
test('the CAPTCHA only passes when Cloudflare says so', async (t) => {
  const env = { TURNSTILE_SECRET_KEY: 'secret' };
  let answer = async () => Response.json({ success: true });
  const calls = t.mock.method(globalThis, 'fetch', () => answer());
  assert.equal(await isHuman(env, 'token'), true);
  for (const [e, token] of [[{}, 'token'], [env, ''], [env, undefined]]) assert.equal(await isHuman(e, token), false);
  assert.equal(calls.mock.callCount(), 1);
  answer = async () => Response.json({ success: false });
  assert.equal(await isHuman(env, 'token'), false);
  answer = async () => { throw new Error('down'); };
  assert.equal(await isHuman(env, 'token'), false);
});
