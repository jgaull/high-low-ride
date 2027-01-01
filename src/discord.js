import { Buffer } from 'node:buffer';
import { RIDE } from './config.js';
import { localTime } from './decide.js';
import { site } from './email.js';
import { caption, makePicture, pages, useVideo } from './instagram.js';
import { videoReady, videoUrl } from './video.js';

// Short, because Instagram's turn comes after this and has to end before the next run.
const DOWNLOAD_TIMEOUT = 15_000, UPLOAD_TIMEOUT = 30_000;

// Anyone with the webhook's address can post to the channel, so it must never end up in an error or the logs.
async function webhook(address, message, files) {
  let r;
  try {
    const url = new URL(address);
    url.searchParams.set('wait', 'true'); // without this, Discord says yes before it has saved the message
    const body = new FormData();
    body.set('payload_json', JSON.stringify({ ...message, attachments: files.map(({ name, alt }, id) => ({ id, filename: name, description: alt })) }));
    files.forEach(({ name, type, data }, i) => body.set(`files[${i}]`, new Blob([data], { type }), name));
    r = await fetch(url, {
      method: 'POST',
      headers: { 'User-Agent': 'DiscordBot (https://highlow.bike, 1)' }, // the format Discord asks for
      body,
      signal: AbortSignal.timeout(UPLOAD_TIMEOUT),
    });
  } catch (e) {
    throw new Error(`no answer from Discord (${e.name})`); // e.message can repeat the address
  }
  if (!r.ok) throw new Error(`Discord answered ${r.status}`);
}

async function read(response, name) {
  const r = await response;
  if (!r.ok) throw new Error(`${name} couldn’t be loaded: ${r.status}`);
  return r.arrayBuffer();
}

// The same four pages as the Instagram album, or null while the video is still being made.
async function album(env, { date, decided_at: decided }, now) {
  const saved = await env.DB.prepare('SELECT video, picture FROM instagram_posts WHERE date = ?').bind(date).first();
  let video = await useVideo(env, date, saved?.video, (now - new Date(decided)) / 60_000);
  if (video === null) return null;
  // Too late to wait for a video, but if Instagram has it, so should a late post here.
  if (!video && saved?.video === 'used') video = await videoReady(date).catch(() => false);

  const first = video
    ? { name: `${date}.mp4`, type: 'video/mp4', data: await read(fetch(videoUrl(date), { signal: AbortSignal.timeout(DOWNLOAD_TIMEOUT) }), 'the video') }
    : { name: `${date}.jpg`, type: 'image/jpeg', data: saved?.picture ? Buffer.from(saved.picture, 'base64') : await makePicture(env, date) };
  return Promise.all(pages(date).map(async ([name, alt], i) => (i === 0 ? { ...first, alt } : {
    name: `${name}.jpg`, type: 'image/jpeg', alt,
    // A Worker can't count on reaching its own site's address, so these come straight from public/.
    data: await read(env.ASSETS.fetch(`${site(env)}/instagram/${name}.jpg`), name),
  })));
}

// Runs every 10 minutes. Never throws.
export async function postToDiscord(env, now = new Date()) {
  if (!env.DISCORD_WEBHOOK) return;
  try {
    const { date, hour } = localTime(now);
    if (hour >= RIDE.lastEmailHour) return;
    const ride = await env.DB.prepare(
      'SELECT date, low_f, decided_at FROM decisions WHERE date = ? AND ride = 1 AND date NOT IN (SELECT date FROM discord_posts)',
    ).bind(date).first();
    const files = ride && await album(env, ride, now);
    if (!files) return;
    // Saved before posting, so trouble with the database can't make it post again every 10 minutes.
    // No row back means another run got here first.
    const mine = await env.DB.prepare(
      'INSERT INTO discord_posts (date, posted_at) VALUES (?, ?) ON CONFLICT(date) DO NOTHING RETURNING date',
    ).bind(date, now.toISOString()).first();
    if (!mine) return;
    try {
      // Local dev and tests swap in their own env.DISCORD, so they never post for real.
      await (env.DISCORD ?? webhook)(env.DISCORD_WEBHOOK, { content: caption(ride.low_f), allowed_mentions: { parse: [] } }, files);
    } catch (e) {
      // If Discord posted it but its answer got lost, the retry posts twice. That beats not posting at all.
      console.error('Discord post failed:', e.message);
      await env.DB.prepare('DELETE FROM discord_posts WHERE date = ?').bind(date).run()
        .catch((e2) => console.error('Discord won’t be tried again today, because the database failed too:', e2.message));
    }
  } catch (e) {
    console.error('Getting the Discord post ready failed, will retry:', e.message);
  }
}
