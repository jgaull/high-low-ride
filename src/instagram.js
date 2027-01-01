import { Buffer } from 'node:buffer';
import { RIDE } from './config.js';
import { localTime } from './decide.js';

const API = 'https://graph.instagram.com';
const VERSION = 'v27.0';
const REFRESH_AFTER = 7 * 86_400_000; // tokens last 60 days, so a failed refresh has weeks of retries

async function graph(token, method, path, params = {}) {
  const url = new URL(`${API}/${path}`);
  const init = { method, headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(15000) };
  if (method === 'POST') init.body = new URLSearchParams(params);
  else url.search = new URLSearchParams(params);
  const r = await fetch(url, init);
  const body = await r.json().catch(() => null);
  // Never put the URL in an error: a refresh has the token in it, and errors are logged.
  if (!r.ok) throw new Error(`Instagram answered ${r.status}: ${body?.error?.message ?? 'no reason given'}`);
  return body;
}
// Local dev and tests swap in their own env.INSTAGRAM, so they never post for real.
const call = (env, ...args) => (env.INSTAGRAM ?? graph)(...args);

async function hashed(text) {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

// A Worker can't change its own secrets, so the secret only starts things off and the refreshed token lives in the
// database. Setting a new secret replaces the saved one.
async function currentToken(env, now) {
  const seed = await hashed(env.INSTAGRAM_TOKEN);
  const save = (token) => env.DB.prepare(
    `INSERT INTO instagram_token (id, token, seed, refreshed_at) VALUES (1, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET token = excluded.token, seed = excluded.seed, refreshed_at = excluded.refreshed_at`,
  ).bind(token, seed, now.toISOString()).run();

  const saved = await env.DB.prepare('SELECT * FROM instagram_token WHERE id = 1').first();
  if (saved?.seed !== seed) {
    await save(env.INSTAGRAM_TOKEN);
    return env.INSTAGRAM_TOKEN;
  }
  if (now - new Date(saved.refreshed_at) < REFRESH_AFTER) return saved.token;
  try {
    const { access_token: token } = await call(env, saved.token, 'GET', 'refresh_access_token', { grant_type: 'ig_refresh_token', access_token: saved.token });
    if (!token) throw new Error('no token in the answer');
    await save(token);
    return token;
  } catch (e) {
    console.error('Instagram token refresh failed, will retry:', e.message);
    return saved.token; // still good until it expires
  }
}

export const caption = (low) => `Tonight we ride! The High Low Ride is on.

Tomorrow’s low is ${Math.round(low)}°, which makes tonight a High Low.

Meet up at Duboce Park at 7:30 p.m., at Duboce and Steiner. Roll out at 8 p.m.

Bring lights and something to share. RSVP at highlow.bike`;

const site = (env) => env.SITE ?? 'https://highlow.bike';

// A screenshot of public/instagram.html with the ride's date on it. It's saved, so Instagram's download, or anyone
// else's, can't use up the browser time.
async function makePicture(env, date) {
  const r = await env.BROWSER.quickAction('screenshot', {
    url: `${site(env)}/instagram?date=${date}`,
    viewport: { width: 1080, height: 1350 },
    screenshotOptions: { type: 'jpeg', quality: 88 },
    waitForSelector: { selector: '[data-ready]', timeout: 20000 },
  });
  const jpeg = Buffer.from(await r.arrayBuffer());
  if (!r.ok || jpeg[0] !== 0xff || jpeg[1] !== 0xd8) throw new Error(`the picture failed: ${r.status} ${jpeg.toString('utf8', 0, 200)}`);
  await env.DB.prepare(
    'INSERT INTO instagram_posts (date, picture) VALUES (?, ?) ON CONFLICT(date) DO UPDATE SET picture = excluded.picture',
  ).bind(date, jpeg.toString('base64')).run();
}

// Where Instagram downloads it: /instagram/2026-12-31.jpg
export async function picture(db, pathname) {
  const date = pathname.match(/^\/instagram\/(\d{4}-\d\d-\d\d)\.jpg$/)?.[1];
  const row = date && await db.prepare('SELECT picture FROM instagram_posts WHERE date = ?').bind(date).first();
  if (!row?.picture) return new Response('Not found', { status: 404 });
  return new Response(Buffer.from(row.picture, 'base64'), { headers: { 'Content-Type': 'image/jpeg', 'Cache-Control': 'no-store' } });
}

async function publish(env, token, { date, low_f: low }, now) {
  const setContainer = (id) => env.DB.prepare(
    'INSERT INTO instagram_posts (date, container) VALUES (?, ?) ON CONFLICT(date) DO UPDATE SET container = excluded.container',
  ).bind(date, id).run();

  const saved = await env.DB.prepare('SELECT container, picture IS NOT NULL AS pictured FROM instagram_posts WHERE date = ?').bind(date).first();
  let container = saved?.container;
  if (!saved?.pictured) await makePicture(env, date);
  const { user_id: account } = await call(env, token, 'GET', `${VERSION}/me`, { fields: 'user_id' });
  if (!container) {
    container = (await call(env, token, 'POST', `${VERSION}/${account}/media`, {
      image_url: `${site(env)}/instagram/${date}.jpg`,
      caption: caption(low),
      alt_text: 'Tonight we ride! Cyclists riding past a row of Victorians at sunset. Meet at Duboce Park at 7:30 p.m., roll out at 8 p.m.',
    })).id;
    await setContainer(container);
  }
  // Asking before publishing is what prevents a double post: if an earlier try went out but its answer got lost,
  // the status is already PUBLISHED.
  const { status_code: state } = await call(env, token, 'GET', `${VERSION}/${container}`, { fields: 'status_code' });
  if (state === 'IN_PROGRESS') return; // the next run picks it up
  if (state === 'ERROR' || state === 'EXPIRED') {
    await setContainer(null);
    throw new Error(`the draft came back ${state}`);
  }
  if (state === 'FINISHED') await call(env, token, 'POST', `${VERSION}/${account}/media_publish`, { creation_id: container });
  else if (state !== 'PUBLISHED') throw new Error(`unknown draft status ${state}`);
  await env.DB.prepare('UPDATE instagram_posts SET posted_at = ?, picture = NULL WHERE date = ?').bind(now.toISOString(), date).run();
}

// Runs every 10 minutes, all year, so the token stays fresh between rides. Never throws.
export async function post(env, now = new Date()) {
  if (!env.INSTAGRAM_TOKEN) return;
  try {
    const token = await currentToken(env, now);
    const { date, hour } = localTime(now);
    if (hour >= RIDE.lastEmailHour) return;
    const ride = await env.DB.prepare(
      `SELECT date, low_f FROM decisions WHERE date = ? AND ride = 1
       AND NOT EXISTS (SELECT 1 FROM instagram_posts p WHERE p.date = decisions.date AND p.posted_at IS NOT NULL)`,
    ).bind(date).first();
    if (ride) await publish(env, token, ride, now);
  } catch (e) {
    console.error('Instagram post failed, will retry:', e.message);
  }
}
