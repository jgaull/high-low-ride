import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { localDb } from '../local-db.mjs';
import { picture, post } from '../src/instagram.js';

const at = (t) => new Date(`2026-09-04T${t}:00Z`); // 15:00Z is 8 a.m.
const JPEG = new Uint8Array([0xff, 0xd8, 1, 2, 3]);
// A pretend Instagram. `fail` maps a kind of request to what goes wrong with it, once.
async function setup({ ride = 1, state = 'FINISHED' } = {}) {
  const ig = { shots: [], albums: [], pages: 0, state, posts: [], calls: [], drafts: 0, fail: {}, accounts: [{ id: '7', username: 'highlowridesf' }] };
  const env = { DB: localDb(), SITE: 'https://test', INSTAGRAM_TOKEN: 'first', BROWSER: { quickAction: async (_action, options) => {
    ig.shots.push(options.url);
    const fail = ig.fail.picture;
    delete ig.fail.picture;
    return fail ? new Response('Browser time limit exceeded for today', { status: 429 }) : new Response(JPEG);
  } }, INSTAGRAM: async (token, method, path, params) => {
    const kind = path.split('/').pop();
    ig.calls.push({ token, kind, path, params });
    const fail = ig.fail[kind];
    delete ig.fail[kind];
    if (fail === 'before') throw new Error('down');
    if (kind === 'assigned_instagram_accounts') return { data: ig.accounts };
    if (kind === 'media' && params.is_carousel_item) return { id: `page${++ig.pages}` };
    if (kind === 'media') {
      if (ig.fail.album > 0 && ig.fail.album--) throw new Error('pages not ready');
      ig.albums.push(params);
      return { id: `draft${++ig.drafts}` };
    }
    if (kind === 'media_publish') {
      ig.posts.push(params.creation_id);
      ig.state = 'PUBLISHED';
      if (fail === 'after') throw new Error('timeout');
      return { id: 'post' };
    }
    return { status_code: ig.state };
  } };
  await env.DB.prepare('INSERT INTO decisions VALUES (?, ?, 60.8, 0, 5, ?)').bind('2026-09-04', ride, at('15:00').toISOString()).run();
  return { env, ig };
}

test('a ride day is posted once, with the picture and the forecast', async () => {
  const { env, ig } = await setup();
  for (const t of ['15:00', '15:10', '20:00']) await post(env, at(t));
  assert.deepEqual(ig.posts, ['draft1']);
  const made = ig.calls.filter((c) => c.params?.is_carousel_item).map((c) => c.params);
  assert.deepEqual(made.map((p) => p.image_url), ['2026-09-04', 'ride', 'next'].map((n) => `https://test/instagram/${n}.jpg`));
  assert.ok(made.every((p) => p.alt_text && !p.caption));
  assert.equal(ig.albums.length, 1);
  assert.equal(ig.albums[0].media_type, 'CAROUSEL');
  assert.equal(ig.albums[0].children, 'page1,page2,page3');
  assert.deepEqual(ig.shots, ['https://test/instagram?date=2026-09-04']);
  assert.match(ig.albums[0].caption, /low is 61°/);
});
test('nothing is posted without a ride, too late, or without a token', async () => {
  for (const [ride, now, token] of [[0, at('15:00'), 'first'], [1, new Date('2026-09-05T02:00:00Z'), 'first'], [1, new Date('2026-09-05T15:00:00Z'), 'first'], [1, at('15:00'), undefined]]) {
    const { env, ig } = await setup({ ride });
    await post({ ...env, INSTAGRAM_TOKEN: token }, now);
    assert.equal(ig.calls.length, 0);
  }
});
test('a failure at any step is retried and never posts twice', async () => {
  for (const [kind, how] of [['picture', 'before'], ['assigned_instagram_accounts', 'before'], ['media', 'before'], ['draft1', 'before'], ['media_publish', 'before'], ['media_publish', 'after']]) {
    const { env, ig } = await setup();
    ig.fail[kind] = how;
    await post(env, at('15:00'));
    await post(env, at('15:10'));
    await post(env, at('15:20'));
    assert.deepEqual(ig.posts, ['draft1'], `${kind} ${how}`);
    assert.ok((await env.DB.prepare('SELECT posted_at FROM instagram_posts').first()).posted_at);
  }
});
test('Instagram can download the picture until the post is up', async () => {
  const { env } = await setup({ state: 'IN_PROGRESS' });
  const get = (path) => picture(env.DB, path);
  assert.equal((await get('/instagram/2026-09-04.jpg')).status, 404);
  await post(env, at('15:00'));
  const r = await get('/instagram/2026-09-04.jpg');
  assert.equal(r.headers.get('Content-Type'), 'image/jpeg');
  assert.deepEqual(new Uint8Array(await r.arrayBuffer()), JPEG);
  for (const bad of ['/instagram/', '/instagram/2026-09-05.jpg', '/instagram/2026-09-04']) assert.equal((await get(bad)).status, 404);
});
test('pages that are slow to process are reused once, then replaced', async () => {
  const { env, ig } = await setup();
  ig.fail.album = 2;
  await post(env, at('15:00'));
  await post(env, at('15:10'));
  assert.equal(ig.pages, 3);
  await post(env, at('15:20'));
  assert.equal(ig.pages, 6);
  assert.equal(ig.albums[0].children, 'page4,page5,page6');
  assert.deepEqual(ig.posts, ['draft1']);
});
test('every page that never changes is a JPEG in the folder the site serves', async () => {
  const { env, ig } = await setup();
  await post(env, at('15:00'));
  const names = ig.calls.filter((c) => c.params?.is_carousel_item).slice(1).map((c) => new URL(c.params.image_url).pathname);
  for (const name of names) assert.equal(readFileSync(new URL(`../public${name}`, import.meta.url)).readUInt16BE(0), 0xffd8);
});
test('a slow draft is waited for and a rejected one is replaced', async () => {
  const { env, ig } = await setup({ state: 'IN_PROGRESS' });
  await post(env, at('15:00'));
  assert.equal(ig.posts.length, 0);
  ig.state = 'ERROR';
  await post(env, at('15:10'));
  assert.equal(ig.posts.length, 0);
  ig.state = 'FINISHED';
  await post(env, at('15:20'));
  assert.deepEqual(ig.posts, ['draft2']);
});
test('it only ever posts to our own account', async () => {
  const { env, ig } = await setup();
  ig.accounts = [{ id: '8', username: 'someoneelse' }];
  await post(env, at('15:00'));
  assert.equal(ig.calls.length, 1);
  ig.accounts.push({ id: '7', username: 'highlowridesf' });
  await post(env, at('15:10'));
  assert.deepEqual(ig.posts, ['draft1']);
  assert.ok(ig.calls.filter((c) => c.kind.startsWith('media')).every((c) => c.path.startsWith('v27.0/7/')));
});
test('real requests carry the token, and errors never show it', async (t) => {
  const { env } = await setup();
  delete env.INSTAGRAM;
  const logged = t.mock.method(console, 'error', () => {});
  const calls = t.mock.method(globalThis, 'fetch', async () => Response.json({ error: { message: 'Bad token' } }, { status: 400 }));
  await post(env, at('15:00'));
  const [url, init] = calls.mock.calls[0].arguments;
  assert.equal(String(url), 'https://graph.facebook.com/v27.0/me/assigned_instagram_accounts?fields=id%2Cusername');
  assert.equal(init.headers.Authorization, 'Bearer first');
  const text = logged.mock.calls.map((c) => c.arguments.join(' ')).join('\n');
  assert.match(text, /400: Bad token/);
  assert.doesNotMatch(text, /first/);
});
test('a page gets minutes, and a whole run still ends before the next one', async (t) => {
  const { env } = await setup();
  delete env.INSTAGRAM;
  const waits = [];
  t.mock.method(AbortSignal, 'timeout', (ms) => { waits.push(ms); return new AbortController().signal; });
  t.mock.method(globalThis, 'fetch', async () => Response.json({ id: '7', data: [{ id: '7', username: 'highlowridesf' }], status_code: 'FINISHED' }));
  await post(env, at('15:00'));
  const pages = waits.slice(1, 4), others = [waits[0], ...waits.slice(4)];
  assert.deepEqual([pages.length, others.length], [3, 4]);
  assert.ok(Math.min(...pages) >= 5 * 60_000);
  assert.ok(Math.max(...pages) + others.reduce((a, b) => a + b) < 9 * 60_000);
});
test('a picture from a day that never got posted is cleared on the next ride day', async () => {
  const { env, ig } = await setup({ state: 'IN_PROGRESS' });
  await post(env, at('15:00'));
  const kept = async () => (await env.DB.prepare('SELECT date FROM instagram_posts WHERE picture IS NOT NULL').all()).results.map((r) => r.date);
  assert.deepEqual(await kept(), ['2026-09-04']);
  await env.DB.prepare("INSERT INTO decisions VALUES ('2026-09-09', 1, 61, 0, 5, 'x')").run();
  await post(env, new Date('2026-09-09T15:00:00Z'));
  assert.deepEqual(await kept(), ['2026-09-09']);
  assert.equal(ig.posts.length, 0);
});
