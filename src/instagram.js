import { Buffer } from 'node:buffer';
import { RIDE } from './config.js';
import { localTime } from './decide.js';
import { site } from './email.js';
import { startVideo, videoReady, videoUrl } from './video.js';

const API = 'https://graph.facebook.com';
export const VERSION = 'v27.0';
export const ACCOUNT = 'highlowridesf';
// Instagram downloads each page before it answers, which can take minutes. The pages go at once and the other five
// requests one by one, so a run ends before the next one, 10 minutes later, could post the same album.
const PAGE_TIMEOUT = 5 * 60_000, TIMEOUT = 40_000;
// Minutes after the call. The post goes out with the picture if the video isn't there by the first, or if Instagram
// is still working on it at the second.
const VIDEO_WAIT = 25, VIDEO_LIMIT = 60;

async function graph(token, method, path, params = {}) {
  const url = new URL(`${API}/${path}`);
  const init = { method, headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(params.is_carousel_item ? PAGE_TIMEOUT : TIMEOUT) };
  if (method === 'POST') init.body = new URLSearchParams(params);
  else url.search = new URLSearchParams(params);
  const r = await fetch(url, init);
  const body = await r.json().catch(() => null);
  if (!r.ok) throw new Error(`Instagram answered ${r.status}: ${body?.error?.message ?? 'no reason given'}`);
  return body;
}
// Local dev and tests swap in their own env.INSTAGRAM, so they never post for real.
export const call = (env, ...args) => (env.INSTAGRAM ?? graph)(...args);

// The token can belong to a business with several accounts, so never just take the first.
export async function accountId(env, token) {
  const { data = [] } = await call(env, token, 'GET', `${VERSION}/me/assigned_instagram_accounts`, { fields: 'id,username' });
  const account = data.find((a) => a.username === ACCOUNT);
  if (!account) throw new Error(`the token has no access to ${ACCOUNT}`);
  return account.id;
}

// Links in Instagram captions can't be tapped. Discord's can, so discord.js passes its own `rsvp`.
export const caption = (low, rsvp = 'RSVP at highlow.bike') => `Tonight we ride! The High Low Ride is on.

Tomorrow’s low is ${Math.round(low)}°, which makes tonight a High Low.

Meet up at Duboce Park at 7:30 p.m., at Duboce and Steiner. Roll out at 8 p.m.

Bring lights and something to share. ${rsvp}`;

// A screenshot of public/instagram.html with the ride's date on it. It's saved, so Instagram's download, or anyone
// else's, can't use up the browser time.
export async function makePicture(env, date) {
  const r = await env.BROWSER.quickAction('screenshot', {
    url: `${site(env)}/instagram?date=${date}`,
    viewport: { width: 1080, height: 1350 },
    screenshotOptions: { type: 'jpeg', quality: 88 },
    waitForSelector: { selector: '[data-ready]', timeout: 20000 },
  });
  const jpeg = Buffer.from(await r.arrayBuffer());
  if (!r.ok || jpeg[0] !== 0xff || jpeg[1] !== 0xd8) throw new Error(`the picture failed: ${r.status} ${jpeg.toString('utf8', 0, 200)}`);
  // Posting clears the picture, but a day that never got posted leaves its own behind.
  await env.DB.prepare('UPDATE instagram_posts SET picture = NULL WHERE date < ?').bind(date).run();
  await env.DB.prepare(
    'INSERT INTO instagram_posts (date, picture) VALUES (?, ?) ON CONFLICT(date) DO UPDATE SET picture = excluded.picture',
  ).bind(date, jpeg.toString('base64')).run();
  return jpeg;
}

// Where Instagram downloads it: /instagram/2026-12-31.jpg
export async function picture(db, pathname) {
  const date = pathname.match(/^\/instagram\/(\d{4}-\d\d-\d\d)\.jpg$/)?.[1];
  const row = date && await db.prepare('SELECT picture FROM instagram_posts WHERE date = ?').bind(date).first();
  if (!row?.picture) return new Response('Not found', { status: 404 });
  return new Response(Buffer.from(row.picture, 'base64'), { headers: { 'Content-Type': 'image/jpeg', 'Cache-Control': 'no-store' } });
}

// The album, in order. Only the first page changes; social/slides.mjs makes the others.
// Instagram crops every page to the shape of the first, so they're all 1080 by 1350.
export const pages = (date) => [
  [date, 'Tonight we ride! Cyclists riding past a row of Victorians at sunset. Meet at Duboce Park at 7:30 p.m., roll out at 8 p.m.'],
  ['ride', 'What is the High Low Ride? A San Francisco group ride that is a celebration of warm nights in the city. Only if there’s a High Low. Meet at 7:30 p.m. at Duboce Park, at Duboce and Steiner. Roll out at 8 p.m. with lights and something to share. Half riding, half chillin’. No rider left behind. Any day: find out at 8 a.m. We’ll let you know the day of the ride.'],
  ['what', 'What is a High Low? One of those rare warm nights in San Francisco. You can shed a layer without fear of freezing in Karl’s icy grasp. Warm: tomorrow’s low is 58° or warmer (a high low). Dry: 30% chance of rain or less. Calm: steady wind of 8 mph or less.'],
  ['next', 'Can’t make it? Join the next High Low Ride. Learn more at highlow.bike.'],
];

// Whether the first page is the video: true, false, or null to look again on the next run.
// discord.js asks too, and can do so after Instagram already has the video.
export async function useVideo(env, date, video, age) {
  if (!env.GITHUB_TOKEN || video === 'failed' || age >= VIDEO_WAIT) return false;
  if (video) return (await videoReady(date)) || null;
  await startVideo(env, date);
  await env.DB.prepare(
    "INSERT INTO instagram_posts (date, video) VALUES (?, 'asked') ON CONFLICT(date) DO UPDATE SET video = excluded.video",
  ).bind(date).run();
  return null;
}

async function publish(env, token, { date, low_f: low, decided_at: decided }, now) {
  const age = (now - new Date(decided)) / 60_000;
  const save = (drafts, album, video) => env.DB.prepare(
    `INSERT INTO instagram_posts (date, pages, container, video) VALUES (?, ?, ?, ?)
     ON CONFLICT(date) DO UPDATE SET pages = excluded.pages, container = excluded.container, video = excluded.video`,
  ).bind(date, drafts, album, video).run();

  const saved = await env.DB.prepare('SELECT pages, container, video, picture IS NOT NULL AS pictured FROM instagram_posts WHERE date = ?').bind(date).first();
  let { pages: drafts, container: album, video } = saved ?? {};
  if (!drafts) {
    const use = await useVideo(env, date, video, age);
    if (use === null) return;
    video = use ? 'used' : video === 'failed' ? video : null;
  }
  // After any trouble with a video, the next try has the picture.
  const startOver = () => save(null, null, video && 'failed');
  if (video !== 'used' && !saved?.pictured) await makePicture(env, date);
  const account = await accountId(env, token);
  const draft = async (params) => (await call(env, token, 'POST', `${VERSION}/${account}/media`, params)).id;
  const status = async (id) => {
    const { status_code: state } = await call(env, token, 'GET', `${VERSION}/${id}`, { fields: 'status_code' });
    return state === 'IN_PROGRESS' && video === 'used' && age >= VIDEO_LIMIT ? 'ERROR' : state;
  };
  if (!album) {
    const retrying = Boolean(drafts);
    drafts ??= (await Promise.all(pages(date).map(([name, alt], i) => draft(i === 0 && video === 'used'
      ? { media_type: 'VIDEO', video_url: videoUrl(date), is_carousel_item: 'true' } // Instagram takes no alt text for videos
      : { image_url: `${site(env)}/instagram/${name}.jpg`, is_carousel_item: 'true', alt_text: alt })))).join(',');
    await save(drafts, null, video);
    // Instagram refuses an album while its video is still being processed.
    if (video === 'used') {
      const state = await status(drafts.split(',')[0]);
      if (state === 'IN_PROGRESS') return;
      if (state !== 'FINISHED') {
        await startOver();
        throw new Error(`the video came back ${state}`);
      }
    }
    try {
      album = await draft({ media_type: 'CAROUSEL', children: drafts, caption: caption(low) });
    } catch (e) {
      // The pages may just need longer to process, so they get a second run. After that, start over with new ones.
      if (retrying) await startOver();
      throw e;
    }
    await save(drafts, album, video);
  }
  // Asking before publishing is what prevents a double post: if an earlier try went out but its answer got lost,
  // the status is already PUBLISHED.
  const state = await status(album);
  if (state === 'IN_PROGRESS') return; // the next run picks it up
  if (state === 'ERROR' || state === 'EXPIRED') {
    await startOver();
    throw new Error(`the draft came back ${state}`);
  }
  if (state === 'FINISHED') await call(env, token, 'POST', `${VERSION}/${account}/media_publish`, { creation_id: album });
  else if (state !== 'PUBLISHED') throw new Error(`unknown draft status ${state}`);
  await env.DB.prepare('UPDATE instagram_posts SET posted_at = ?, picture = NULL WHERE date = ?').bind(now.toISOString(), date).run();
}

// Runs every 10 minutes. Never throws.
export async function post(env, now = new Date()) {
  if (!env.INSTAGRAM_TOKEN) return;
  try {
    const { date, hour } = localTime(now);
    if (hour >= RIDE.lastEmailHour) return;
    const ride = await env.DB.prepare(
      `SELECT date, low_f, decided_at FROM decisions WHERE date = ? AND ride = 1
       AND NOT EXISTS (SELECT 1 FROM instagram_posts p WHERE p.date = decisions.date AND p.posted_at IS NOT NULL)`,
    ).bind(date).first();
    if (ride) await publish(env, env.INSTAGRAM_TOKEN, ride, now);
  } catch (e) {
    console.error('Instagram post failed, will retry:', e.message);
  }
}
