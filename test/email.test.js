import test from 'node:test';
import assert from 'node:assert/strict';
import { localDb } from '../local-db.mjs';
import { localResend } from '../local-resend.mjs';
import { isHuman, linkPage, moveToResend, notify, subscribe, tidy } from '../src/email.js';

const at = (t) => new Date(`2026-09-04T${t}:00Z`); // 15:00Z is 8 a.m.
function setup() {
  const out = [];
  const RESEND = localResend((email) => { out.push(email); });
  return { env: { DB: localDb(), SITE: 'https://test', RESEND_API_KEY: 'key', RESEND }, out, list: () => [...RESEND.contacts.values()] };
}
const tokenIn = (email) => email.text.match(/token=([\w-]+)/)[1];
const decide = (env, ride) => env.DB.prepare('INSERT INTO decisions VALUES (?, ?, 61, 0, 5, ?)').bind('2026-09-04', ride, at('15:00').toISOString()).run();
const rows = async (env, table) => (await env.DB.prepare(`SELECT * FROM ${table}`).all()).results;
async function join(env, out, email) {
  await subscribe(env, email, at('10:00'));
  const token = tokenIn(out.pop());
  await linkPage(env, 'confirm', token, 'POST', at('10:01'));
  return token;
}
// Someone who signed up before Resend kept the list.
const before = (env, email, token, confirmed = '2026-08-01') =>
  env.DB.prepare('INSERT INTO subscribers (email, token, asked_at, confirmed_at) VALUES (?, ?, ?, ?)').bind(email, token, '2026-09-01', confirmed).run();
// Makes matching requests fail. With `late`, they go through but we never hear back.
function breakIt(env, match, late = false) {
  const good = env.RESEND;
  env.RESEND = async (...args) => {
    if (!match.test(`${args[1]} ${args[2]}`)) return good(...args);
    if (late) await good(...args);
    throw new Error('timeout');
  };
  return () => { env.RESEND = good; };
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
  assert.match(out[0].text, /going\?rider=[0-9a-f-]{36}\s[^]*Unsubscribe: https:\/\/resend/);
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
test('no address is ever saved here', async () => {
  const { env, out } = setup();
  await subscribe(env, 'secret@example.com', at('10:00'));
  const token = tokenIn(out[0]);
  assert.doesNotMatch(Buffer.from(token, 'base64url').toString('latin1'), /secret/);
  await linkPage(env, 'confirm', token, 'POST', at('10:01'));
  await decide(env, 1);
  await notify(env, at('15:00'));
  const tables = (await env.DB.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all()).results;
  for (const { name } of tables) assert.doesNotMatch(JSON.stringify(await rows(env, name)), /secret|example\.com/);
});
test('opening a confirm link changes nothing until the button is pressed', async () => {
  const { env, out, list } = setup();
  await subscribe(env, 'a@example.com', at('10:00'));
  const token = tokenIn(out.pop());
  await linkPage(env, 'confirm', token, 'GET', at('10:01'));
  assert.equal(list().length, 0);
  await linkPage(env, 'confirm', token, 'POST', at('10:01'));
  await linkPage(env, 'confirm', token, 'POST', at('10:02'));
  assert.equal(list().length, 1);
});
test('a confirm link that is old, altered or from another key does nothing', async () => {
  const { env, out, list } = setup();
  await subscribe(env, 'a@example.com', at('10:00'));
  const token = tokenIn(out.pop());
  const press = async (t, e = env, now = at('10:01')) => (await linkPage(e, 'confirm', t, 'POST', now)).status;
  assert.equal(await press(token, env, new Date('2026-09-11T10:00:00Z')), 404);
  assert.equal(await press(token, { ...env, RESEND_API_KEY: 'other' }), 404);
  for (const bad of [null, '', 'nope', '!!', `${token.slice(0, 30)}${token[30] === 'A' ? 'B' : 'A'}${token.slice(31)}`]) assert.equal(await press(bad), 404);
  await assert.rejects(press(token, { ...env, RESEND_API_KEY: undefined })); // never falls back to a guessable key
  assert.equal(list().length, 0);
});
test('if Resend is down when they confirm, they can press the button again', async () => {
  const { env, out, list } = setup();
  await subscribe(env, 'a@example.com', at('10:00'));
  const token = tokenIn(out.pop());
  const fix = breakIt(env, /POST \/contacts/);
  const r = await linkPage(env, 'confirm', token, 'POST', at('10:01'));
  assert.equal(r.status, 502);
  assert.match(await r.text(), /<button>/);
  fix();
  assert.equal((await linkPage(env, 'confirm', token, 'POST', at('10:02'))).status, 200);
  assert.equal(list().length, 1);
});
test('a failed ride email is retried, and never goes out twice', async () => {
  for (const [match, late] of [[/POST \/broadcasts$/, false], [/POST \/broadcasts$/, true], [/send$/, false], [/send$/, true]]) {
    const { env, out } = setup();
    await join(env, out, 'a@example.com');
    await decide(env, 1);
    const fix = breakIt(env, match, late);
    await notify(env, at('15:00'));
    fix();
    await notify(env, at('15:10'));
    await notify(env, at('15:20'));
    assert.equal(out.length, 1, `${match} ${late}`);
  }
});
test('signing up again looks the same and sends nothing extra that day', async () => {
  const { env, out } = setup();
  assert.equal(await subscribe(env, 'a@example.com', at('10:00')), 200);
  assert.equal(await subscribe(env, 'A@example.com', at('11:00')), 200);
  assert.equal(out.length, 1);
  assert.equal(await subscribe(env, 'a@example.com', new Date('2026-09-05T11:00:00Z')), 200);
  assert.equal(out.length, 2);
});
test('bad addresses are refused and failures can be retried', async () => {
  const { env, out } = setup();
  for (const bad of ['', 'nope', 'a@b', 'a@b.com, c@d.com', null, { a: 1 }]) assert.equal(await subscribe(env, bad), 400);
  const fix = breakIt(env, /emails/);
  assert.equal(await subscribe(env, 'a@example.com', at('10:00')), 502);
  fix();
  assert.equal(await subscribe(env, 'a@example.com', at('10:01')), 200);
  assert.equal(out.length, 1);
});
test('unsubscribed people are deleted overnight, and can come back', async () => {
  const { env, out, list } = setup();
  for (const n of ['a', 'b']) await join(env, out, `${n}@example.com`);
  list()[0].unsubscribed = true;
  await tidy(env, at('15:00'));
  assert.equal(list().length, 2);
  await tidy(env, at('10:10')); // 3:10 a.m.
  assert.deepEqual(list().map((c) => c.email), ['b@example.com']);
  list()[0].unsubscribed = true;
  await subscribe(env, 'b@example.com', new Date('2026-09-05T11:00:00Z'));
  await linkPage(env, 'confirm', tokenIn(out.pop()), 'POST', new Date('2026-09-05T11:01:00Z'));
  assert.deepEqual(list().map((c) => c.unsubscribed), [false]);
});
test('who asked for a confirmation is forgotten after a day', async () => {
  const { env } = setup();
  await subscribe(env, 'a@example.com', at('10:00'));
  await tidy(env, at('20:00'));
  assert.equal((await rows(env, 'confirmations')).length, 1);
  await tidy(env, new Date('2026-09-05T10:00:00Z'));
  assert.equal((await rows(env, 'confirmations')).length, 0);
});
test('earlier subscribers all move before the ride email goes out', async () => {
  const { env, out, list } = setup();
  for (let i = 0; i < 45; i++) await before(env, `${i}@example.com`, `t${i}`);
  await decide(env, 1);
  const fix = breakIt(env, /POST \/contacts/);
  await moveToResend(env);
  await notify(env, at('15:00'));
  assert.deepEqual([(await rows(env, 'subscribers')).length, out.length], [45, 0]);
  fix();
  for (const t of ['15:10', '15:20', '15:30', '15:40', '15:50']) {
    assert.equal(out.length, 0);
    await moveToResend(env);
    await notify(env, at(t));
  }
  assert.equal(new Set(out.map((e) => e.to)).size, 45);
  assert.deepEqual([out.length, list().length, (await rows(env, 'subscribers')).length], [45, 45, 0]);
});
test('links in emails from before the move still work', async () => {
  const { env, list } = setup();
  await before(env, 'moved@example.com', 'moved');
  await moveToResend(env);
  await before(env, 'waiting@example.com', 'waiting', null);
  await before(env, 'not-moved@example.com', 'not-moved');
  await moveToResend({ ...env, RESEND: async () => { throw new Error('down'); } });

  await linkPage(env, 'unsubscribe', 'moved', 'GET');
  assert.equal(list().length, 1);
  const fix = breakIt(env, /DELETE/);
  assert.equal((await linkPage(env, 'unsubscribe', 'moved', 'POST')).status, 502);
  fix();
  for (const token of ['moved', 'moved', 'not-moved', 'nope']) assert.equal((await linkPage(env, 'unsubscribe', token, 'POST')).status, 200);
  assert.equal(list().length, 0);

  await linkPage(env, 'confirm', 'waiting', 'POST');
  await moveToResend(env); // clears the row of the one who left before being moved
  assert.deepEqual(list().map((c) => c.email), ['waiting@example.com']);
  assert.deepEqual([(await rows(env, 'subscribers')).length, (await rows(env, 'old_links')).map((r) => r.token)], [0, ['moved', 'waiting']]);
});
test('an old unsubscribe link still works after they sign up again', async () => {
  for (const how of ['while on the list', 'after leaving', 'before the move']) {
    const { env, out, list } = setup();
    await before(env, 'a@example.com', 'old');
    if (how !== 'before the move') await moveToResend(env);
    if (how === 'after leaving') {
      list()[0].unsubscribed = true;
      await tidy(env, at('10:00')); // 3 a.m.
      assert.equal(list().length, 0);
    }
    await join(env, out, 'a@example.com');
    assert.equal(list().length, 1);
    assert.match(await (await linkPage(env, 'unsubscribe', 'old', 'POST')).text(), /You’re off the list/);
    assert.equal(list().length, 0, how);
  }
});
test('an old link that finds nobody does not promise they are off the list', async () => {
  const { env, list } = setup();
  await before(env, 'a@example.com', 'old');
  await moveToResend(env);
  env.RESEND.contacts.delete(list()[0].id);
  assert.match(await (await linkPage(env, 'unsubscribe', 'old', 'POST')).text(), /out of date/);
});
test('an old link works again and again as they leave and come back', async () => {
  const { env, out, list } = setup();
  await before(env, 'a@example.com', 'old');
  await moveToResend(env);
  const press = async () => (await (await linkPage(env, 'unsubscribe', 'old', 'POST')).text()).match(/<h1>(.*)<\/h1>/)[1];
  for (const day of ['2026-09-05', '2026-09-07']) {
    assert.equal(await press(), 'You’re off the list');
    assert.equal(list().length, 0);
    assert.equal(await press(), 'That link is out of date');
    await subscribe(env, 'a@example.com', new Date(`${day}T10:00:00Z`));
    await linkPage(env, 'confirm', tokenIn(out.pop()), 'POST', new Date(`${day}T10:01:00Z`));
    assert.equal(list().length, 1);
  }
});
test('an old link never makes a false promise after the Resend key changes', async () => {
  const { env, out, list } = setup();
  await before(env, 'a@example.com', 'old');
  await moveToResend(env);
  env.RESEND_API_KEY = 'new key';
  await join(env, out, 'a@example.com');
  for (let i = 0; i < 2; i++) assert.match(await (await linkPage(env, 'unsubscribe', 'old', 'POST')).text(), /out of date/);
  assert.equal(list().length, 1);
});
test('a bad key is not mistaken for refused addresses', async () => {
  const { env, out } = setup();
  for (let i = 0; i < 25; i++) await before(env, `${i}@example.com`, `t${i}`);
  await decide(env, 1);
  const good = env.RESEND;
  env.RESEND = async () => { throw Object.assign(new Error('API key is invalid'), { status: 400 }); };
  await moveToResend(env, at('15:00'));
  env.RESEND = good;
  for (const t of ['15:10', '15:20', '15:30']) {
    await moveToResend(env, at(t));
    await notify(env, at(t));
  }
  assert.equal(out.length, 25);
});
test('unsubscribing in the middle of the move sticks', async () => {
  // When the button is pressed: before they're added, after, or after an add we never heard back about.
  for (const moment of ['before', 'after', 'lost']) {
    const { env, out, list } = setup();
    await before(env, 'a@example.com', 'a');
    await before(env, 'b@example.com', 'b');
    await decide(env, 1);
    const good = env.RESEND;
    const leave = async () => assert.match(await (await linkPage(env, 'unsubscribe', 'b', 'POST')).text(), /You’re off the list/);
    env.RESEND = async (...args) => {
      const theirs = args[1] === 'POST' && args[3]?.email === 'b@example.com';
      if (theirs && moment === 'before') await leave();
      const answer = await good(...args);
      if (theirs && moment === 'after') await leave();
      if (theirs && moment === 'lost') throw new Error('timeout');
      return answer;
    };
    await moveToResend(env, at('15:00'));
    env.RESEND = good;
    if (moment === 'lost') await leave();
    await moveToResend(env, at('15:10'));
    await notify(env, at('15:10'));
    assert.deepEqual(list().map((c) => c.email), ['a@example.com'], moment);
    assert.deepEqual(out.map((e) => e.to), ['a@example.com'], moment);
    assert.equal((await rows(env, 'subscribers')).length, 0, moment);
  }
});
test('the ride email waits until someone who left is really gone', async () => {
  const { env, out } = setup();
  await join(env, out, 'a@example.com');
  await before(env, 'b@example.com', 'b');
  await decide(env, 1);
  await linkPage(env, 'unsubscribe', 'b', 'POST');
  const fix = breakIt(env, /DELETE/);
  await moveToResend(env, at('15:00'));
  await notify(env, at('15:00'));
  assert.equal(out.length, 0);
  fix();
  await moveToResend(env, at('15:10'));
  await notify(env, at('15:10'));
  assert.deepEqual(out.map((e) => e.to), ['a@example.com']);
});
test('someone leaving whose address Resend refuses holds up nobody, but a bad key does', async () => {
  const { env, out } = setup();
  await join(env, out, 'a@example.com');
  for (const n of ['bad', 'c']) await before(env, `${n}@example.com`, n);
  await decide(env, 1);
  for (const n of ['bad', 'c']) await linkPage(env, 'unsubscribe', n, 'POST');
  const good = env.RESEND;
  const run = async (t, refuses) => {
    env.RESEND = async (...args) => {
      if (refuses(args)) throw Object.assign(new Error('refused'), { status: 400 });
      return good(...args);
    };
    await moveToResend(env, at(t));
    await notify(env, at(t));
  };
  await run('15:00', () => true);
  assert.deepEqual([out.length, (await rows(env, 'subscribers')).length], [0, 2]);
  await run('15:10', ([, , path]) => path.includes('bad'));
  assert.deepEqual(out.map((e) => e.to), ['a@example.com']);
  assert.equal((await rows(env, 'subscribers')).length, 0);
});
test('an address Resend refuses holds up nobody else, and is tried again', async () => {
  const { env, out, list } = setup();
  await before(env, 'bad@example.com', 'bad');
  for (let i = 0; i < 25; i++) await before(env, `${i}@example.com`, `t${i}`);
  await decide(env, 1);
  const good = env.RESEND;
  env.RESEND = async (...args) => {
    if (args[1] === 'POST' && args[3]?.email === 'bad@example.com') throw Object.assign(new Error('refused'), { status: 422 });
    return good(...args);
  };
  for (const t of ['15:00', '15:10', '15:20']) {
    await moveToResend(env, at(t));
    await notify(env, at(t));
  }
  assert.equal(out.length, 25);
  assert.deepEqual((await rows(env, 'subscribers')).map((r) => r.email), ['bad@example.com']);
  env.RESEND = good;
  await moveToResend(env, at('15:30'));
  assert.equal(list().length, 26);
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
