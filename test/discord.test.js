import test from 'node:test';
import assert from 'node:assert/strict';
import { localDb } from '../local-db.mjs';
import { message, postToDiscord } from '../src/discord.js';

const WEBHOOK = 'https://discord.example/api/webhooks/1/made-up';
const at = (t) => new Date(`2026-09-04T${t}:00Z`); // 15:00Z is 8 a.m.
function setup(more) {
  const out = [];
  const env = { DB: localDb(), DISCORD_WEBHOOK: WEBHOOK, DISCORD: async (address, body) => { out.push({ address, body }); }, ...more };
  return { env, out };
}
const decide = (env, ride) => env.DB.prepare('INSERT INTO decisions VALUES (?, ?, 61, 0, 5, ?)').bind('2026-09-04', ride, at('15:00').toISOString()).run();

test('posts once, and only after the call', async () => {
  const { env, out } = setup();
  await postToDiscord(env, at('15:00'));
  assert.equal(out.length, 0);
  await decide(env, 1);
  await postToDiscord(env, at('15:00'));
  await postToDiscord(env, at('15:10'));
  assert.deepEqual(out, [{ address: WEBHOOK, body: { content: message(env), allowed_mentions: { parse: [] } } }]);
  assert.equal(message(env), '**The ride is on tonight!** Meet at Duboce Park. Details and RSVP: https://highlow.bike');
});
test('no post when the ride is off, it is too late or there is no webhook', async () => {
  for (const [ride, now, more] of [[0, at('15:00')], [1, new Date('2026-09-05T02:00:00Z')], [1, at('15:00'), { DISCORD_WEBHOOK: undefined }]]) {
    const { env, out } = setup(more);
    await decide(env, ride);
    await postToDiscord(env, now);
    assert.equal(out.length, 0);
  }
});
test('a failed post does not throw, and is retried', async (t) => {
  t.mock.method(console, 'error', () => {});
  const { env, out } = setup();
  await decide(env, 1);
  const good = env.DISCORD;
  env.DISCORD = async () => { throw new Error('down'); };
  await postToDiscord(env, at('15:00'));
  env.DISCORD = good;
  await postToDiscord(env, at('15:10'));
  await postToDiscord(env, at('15:20'));
  assert.equal(out.length, 1);
});
test('if the database fails too, the log has both errors and does not promise a retry', async (t) => {
  const log = t.mock.method(console, 'error', () => {});
  const { env, out } = setup({ DISCORD: async () => { throw new Error('Discord down'); } });
  await decide(env, 1);
  const { prepare } = env.DB;
  env.DB.prepare = (sql) => (sql.startsWith('DELETE') ? { bind: () => ({ run: async () => { throw new Error('D1 down'); } }) } : prepare(sql));
  await postToDiscord(env, at('15:00'));
  const lines = log.mock.calls.map((c) => c.arguments.join(' '));
  assert.equal(lines.length, 2);
  assert.match(lines[0], /Discord down/);
  assert.match(lines[1], /won’t be tried again today.*D1 down/);
  assert.equal(out.length, 0);
});
test('the webhook gets JSON, and its address stays out of the logs', async (t) => {
  const log = t.mock.method(console, 'error', () => {});
  const fetched = t.mock.method(globalThis, 'fetch', async () => new Response('{}'));
  const post = async (more) => {
    const { env } = setup({ DISCORD: undefined, ...more });
    await decide(env, 1);
    await postToDiscord(env, at('15:00'));
    return env;
  };
  const env = await post();
  const [url, init] = fetched.mock.calls[0].arguments;
  assert.equal(String(url), `${WEBHOOK}?wait=true`);
  assert.equal(init.method, 'POST');
  assert.equal(JSON.parse(init.body).content, message(env));
  assert.equal(log.mock.callCount(), 0);

  fetched.mock.mockImplementation(async () => new Response('', { status: 404 }));
  await post();
  fetched.mock.mockImplementation(async (u) => { throw new TypeError(`cannot load ${u}`); });
  await post();
  await post({ DISCORD_WEBHOOK: 'made-up, not an address' });
  const lines = log.mock.calls.map((c) => c.arguments.join(' '));
  assert.equal(lines.length, 3);
  assert.match(lines[0], /404/);
  for (const line of lines) assert.doesNotMatch(line, /made-up/);
});
