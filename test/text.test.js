import test from 'node:test';
import assert from 'node:assert/strict';
import { localDb } from '../local-db.mjs';
import { localResend } from '../local-resend.mjs';
import { TEXT_NUMBER } from '../src/config.js';
import { alertTexts, textNumber } from '../src/text.js';

const at = (t) => new Date(`2026-09-04T${t}:00Z`); // 15:00Z is 8 a.m.
function setup(more) {
  const out = [];
  const env = { DB: localDb(), ZAPIER_EMAIL: 'zap@example.com', RESEND: localResend((email) => out.push(email)), ...more };
  return { env, out };
}
const decide = (env, ride) => env.DB.prepare('INSERT INTO decisions VALUES (?, ?, 61, 0, 5, ?)').bind('2026-09-04', ride, at('15:00').toISOString()).run();

test('Zapier is told once, and only on a ride day', async () => {
  const { env, out } = setup();
  await alertTexts(env, at('15:00'));
  assert.equal(out.length, 0); // no call yet
  await decide(env, 1);
  await alertTexts(env, at('15:00'));
  await alertTexts(env, at('15:10'));
  assert.deepEqual(out.map((e) => e.to), ['zap@example.com']);
});
test('no text when the ride is off or it is too late', async () => {
  for (const [ride, now] of [[0, at('15:00')], [1, new Date('2026-09-05T02:00:00Z')]]) {
    const { env, out } = setup();
    await decide(env, ride);
    await alertTexts(env, now);
    assert.equal(out.length, 0);
  }
});
test('a failed send does not throw, and is retried with the same key', async () => {
  const { env, out } = setup();
  await decide(env, 1);
  const good = env.RESEND;
  const keys = [];
  env.RESEND = async (_e, _method, _path, _email, key) => { keys.push(key); throw new Error('down'); };
  await alertTexts(env, at('15:00'));
  env.RESEND = good;
  await alertTexts(env, at('15:10'));
  assert.equal(out.length, 1);
  assert.equal(out[0].key, keys[0]);
});
test('texts are off until the Zapier address is set', async () => {
  const { env, out } = setup({ ZAPIER_EMAIL: undefined });
  await decide(env, 1);
  await alertTexts(env, at('15:00'));
  assert.equal(textNumber(env), null);
  assert.equal(out.length, 0);
  assert.equal(textNumber(setup().env), TEXT_NUMBER);
});
