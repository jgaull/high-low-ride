import test from 'node:test';
import assert from 'node:assert/strict';
import { localDb } from '../local-db.mjs';
import { postToDiscord, webhook } from '../src/discord.js';
import { pages, post } from '../src/instagram.js';

const WEBHOOK = 'https://discord.example/api/webhooks/1/made-up';
const DATE = '2026-09-04';
const at = (t) => new Date(`${DATE}T${t}:00Z`); // 15:00Z is 8 a.m.
const PICTURE = new Uint8Array([0xff, 0xd8, 1]);
const text = (data) => new TextDecoder().decode(data);
async function setup({ ride = 1, ...more } = {}) {
  const out = [], shots = [];
  const env = {
    DB: localDb(), DISCORD_WEBHOOK: WEBHOOK,
    DISCORD: async (address, message, file) => { out.push({ address, message, file }); },
    BROWSER: { quickAction: async (_action, { url }) => { shots.push(url); return new Response(PICTURE); } },
    ...more,
  };
  if (ride !== null) await env.DB.prepare('INSERT INTO decisions VALUES (?, ?, 60.8, 0, 5, ?)').bind(DATE, ride, at('15:00').toISOString()).run();
  return { env, out, shots };
}
// A pretend GitHub. `ready` says whether the video is there yet.
function github(t) {
  const gh = { ready: false, started: 0 };
  t.mock.method(globalThis, 'fetch', async (url, { method } = {}) => {
    if (method === 'POST') { gh.started++; return new Response(null, { status: 204 }); }
    assert.match(String(url), /2026-09-04\.mp4$/);
    return gh.ready ? new Response(method === 'HEAD' ? null : 'the video') : new Response(null, { status: 404 });
  });
  return gh;
}

test('posts once, with the picture Instagram gets and a caption with an RSVP link', async () => {
  const { env, out, shots } = await setup();
  for (const time of ['15:00', '15:10', '20:00']) await postToDiscord(env, at(time));
  assert.equal(out.length, 1);
  const [{ address, message, file }] = out;
  assert.equal(address, WEBHOOK);
  assert.deepEqual(message, { flags: 4, allowed_mentions: { parse: [] }, content: `Tonight we ride! The High Low Ride is on.

Tomorrow’s low is 61°, which makes tonight a High Low.

Meet up at Duboce Park at 7:30 p.m., at Duboce and Steiner. Roll out at 8 p.m.

Bring lights and something to share. [RSVP](https://highlow.bike)` });
  assert.equal(file.name, `${DATE}.jpg`);
  assert.equal(file.alt, pages(DATE)[0][1]);
  assert.deepEqual(new Uint8Array(file.data), PICTURE);
  assert.equal(shots.length, 1);
});
test('Instagram reuses the picture made for Discord', async () => {
  const { env, out, shots } = await setup({
    INSTAGRAM_TOKEN: 'token', INSTAGRAM: async () => ({ id: '7', status_code: 'FINISHED', data: [{ id: '7', username: 'highlowridesf' }] }),
  });
  await postToDiscord(env, at('15:00'));
  await post(env, at('15:00'));
  assert.equal(out.length, 1);
  assert.equal(shots.length, 1);
});
test('no post before the call, when the ride is off, when it is too late or without a webhook', async () => {
  for (const [more, now] of [[{ ride: null }, at('15:00')], [{ ride: 0 }, at('15:00')], [{}, new Date('2026-09-05T02:00:00Z')], [{ DISCORD_WEBHOOK: undefined }, at('15:00')]]) {
    const { env, out } = await setup(more);
    await postToDiscord(env, now);
    assert.equal(out.length, 0);
  }
});
test('waits for the video, which only gets started once', async (t) => {
  const gh = github(t);
  const { env, out, shots } = await setup({ GITHUB_TOKEN: 'token' });
  await postToDiscord(env, at('15:00'));
  await postToDiscord(env, at('15:10'));
  assert.equal(out.length, 0);
  gh.ready = true;
  await postToDiscord(env, at('15:20'));
  assert.equal(out[0].file.name, `${DATE}.mp4`);
  assert.equal(text(out[0].file.data), 'the video');
  assert.equal(out[0].file.type, 'video/mp4');
  assert.equal(gh.started, 1);
  assert.equal(shots.length, 0);
});
test('a video that fails to download is tried again', async (t) => {
  t.mock.method(console, 'error', () => {});
  const gh = github(t);
  const { env, out } = await setup({ GITHUB_TOKEN: 'token' });
  await postToDiscord(env, at('15:00'));
  gh.ready = true;
  const { fetch } = globalThis;
  globalThis.fetch = async (url, init) => (init?.method === 'HEAD' ? fetch(url, init) : new Response('', { status: 500 }));
  await postToDiscord(env, at('15:10'));
  globalThis.fetch = fetch;
  assert.equal(out.length, 0);
  await postToDiscord(env, at('15:20'));
  assert.equal(out[0].file.name, `${DATE}.mp4`);
});
test('a video that is not there in time is swapped for the picture', async (t) => {
  const gh = github(t);
  const { env, out } = await setup({ GITHUB_TOKEN: 'token' });
  await postToDiscord(env, at('15:00'));
  gh.ready = true; // finished just too late, so Instagram gets the picture too
  await postToDiscord(env, at('15:25'));
  assert.equal(out[0].file.name, `${DATE}.jpg`);
});
test('a video that keeps failing is swapped for the picture, even if Instagram has it', async (t) => {
  t.mock.method(console, 'error', () => {});
  for (const video of ['asked', 'used']) {
    for (const broken of ['download', 'upload']) {
      const tried = [], posted = [];
      const { env } = await setup({ GITHUB_TOKEN: 'token', DISCORD: async (_address, _message, file) => {
        tried.push(file.name);
        if (file.type === 'video/mp4') throw new Error('Discord answered 413');
        posted.push(file.name);
      } });
      t.mock.method(globalThis, 'fetch', async (_url, { method } = {}) => (broken === 'download' && method !== 'HEAD' ? new Response('', { status: 500 }) : new Response(method === 'HEAD' ? null : 'the video')));
      await env.DB.prepare('INSERT INTO instagram_posts (date, video) VALUES (?, ?)').bind(DATE, video).run();
      for (const time of ['15:00', '15:10', '15:20']) await postToDiscord(env, at(time));
      assert.deepEqual(posted, [], `${video}, ${broken}`);
      assert.equal(tried.length, broken === 'upload' ? 3 : 0);
      await postToDiscord(env, at('15:30'));
      await postToDiscord(env, at('15:40'));
      assert.deepEqual(posted, [`${DATE}.jpg`], `${video}, ${broken}`);
    }
  }
});
test('the picture goes out right away if Instagram turned the video down', async (t) => {
  github(t).ready = true;
  const { env, out } = await setup({ GITHUB_TOKEN: 'token' });
  await env.DB.prepare("INSERT INTO instagram_posts (date, video) VALUES (?, 'failed')").bind(DATE).run();
  await postToDiscord(env, at('15:10'));
  assert.equal(out[0].file.name, `${DATE}.jpg`);
});
test('a failure at any step does not throw, and is retried', async (t) => {
  t.mock.method(console, 'error', () => {});
  const broken = {
    DISCORD: async () => { throw new Error('down'); },
    BROWSER: { quickAction: async () => new Response('limit', { status: 429 }) },
  };
  for (const part of Object.keys(broken)) {
    const { env, out } = await setup();
    await postToDiscord({ ...env, [part]: broken[part] }, at('15:00'));
    assert.equal(out.length, 0, part);
    await postToDiscord(env, at('15:10'));
    await postToDiscord(env, at('15:20'));
    assert.equal(out.length, 1, part);
  }
});
test('if the database fails too, the log has both errors and does not promise a retry', async (t) => {
  const log = t.mock.method(console, 'error', () => {});
  const { env } = await setup({ DISCORD: async () => { throw new Error('Discord down'); } });
  const { prepare } = env.DB;
  env.DB.prepare = (sql) => (sql.startsWith('DELETE') ? { bind: () => ({ run: async () => { throw new Error('D1 down'); } }) } : prepare(sql));
  await postToDiscord(env, at('15:00'));
  const lines = log.mock.calls.map((c) => c.arguments.join(' '));
  assert.equal(lines.length, 2);
  assert.match(lines[0], /Discord down/);
  assert.match(lines[1], /won’t be tried again today.*D1 down/);
});
test('the webhook gets the file the way Discord expects, and its address stays out of the logs', async (t) => {
  const log = t.mock.method(console, 'error', () => {});
  const fetched = t.mock.method(globalThis, 'fetch', async () => new Response('{}'));
  const send = async (more) => postToDiscord((await setup({ DISCORD: undefined, ...more })).env, at('15:00'));
  await send();
  const [url, { method, body }] = fetched.mock.calls[0].arguments;
  assert.equal(String(url), `${WEBHOOK}?wait=true`);
  assert.equal(method, 'POST');
  const message = JSON.parse(body.get('payload_json'));
  assert.match(message.content, /\[RSVP\]\(https:\/\/highlow\.bike\)$/);
  assert.equal(message.flags, 4);
  const alt = pages(DATE)[0][1];
  assert.deepEqual(message.attachments, [{ id: 0, filename: `${DATE}.jpg`, description: alt }]);
  assert.ok(alt.length <= 1024); // Discord's limit
  assert.equal(body.get('files[0]').name, `${DATE}.jpg`);
  assert.equal(body.get('files[0]').type, 'image/jpeg');
  assert.equal(log.mock.callCount(), 0);

  fetched.mock.mockImplementation(async () => new Response('', { status: 404 }));
  await send();
  fetched.mock.mockImplementation(async (u) => { throw new TypeError(`cannot load ${u}`); });
  await send();
  await send({ DISCORD_WEBHOOK: 'made-up, not an address' });
  const lines = log.mock.calls.map((c) => c.arguments.join(' '));
  assert.equal(lines.length, 3);
  assert.match(lines[0], /404/);
  for (const line of lines) assert.doesNotMatch(line, /made-up/);
});

test('the webhook can send several files in one message, in order', async (t) => {
  const fetched = t.mock.method(globalThis, 'fetch', async () => new Response('{}'));
  const file = (name, type) => ({ name, type, alt: `about ${name}`, data: Buffer.from(name) });
  await webhook(WEBHOOK, { content: 'hi' }, [file('1.mp4', 'video/mp4'), file('2.jpg', 'image/jpeg')]);
  const { body } = fetched.mock.calls[0].arguments[1];
  assert.deepEqual(JSON.parse(body.get('payload_json')), { content: 'hi', attachments: [
    { id: 0, filename: '1.mp4', description: 'about 1.mp4' }, { id: 1, filename: '2.jpg', description: 'about 2.jpg' },
  ] });
  assert.equal(body.get('files[0]').type, 'video/mp4');
  assert.equal(await body.get('files[1]').text(), '2.jpg');
});
