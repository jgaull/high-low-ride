import { Buffer } from 'node:buffer';
import { RIDE } from './config.js';
import { localTime } from './decide.js';
import { site } from './email.js';
import { caption, makePicture, pages, useVideo } from './instagram.js';
import { videoUrl } from './video.js';

// Short, because Instagram's turn comes after this and has to end before the next run.
const DOWNLOAD_TIMEOUT = 15_000, UPLOAD_TIMEOUT = 30_000;

// Discord won't make a link of words that look like an address themselves, so the link is just on “RSVP”.
export const message = (env, low) => ({
  content: caption(low, `[RSVP](${site(env)})`),
  flags: 4, // no preview of the website under the video
  allowed_mentions: { parse: [] },
});

// Anyone with the webhook's address can post to the channel, so it must never end up in an error or the logs.
// Takes one file or several.
export async function webhook(address, post, files) {
  const all = [files].flat();
  let r;
  try {
    const url = new URL(address);
    url.searchParams.set('wait', 'true'); // without this, Discord says yes before it has saved the message
    const body = new FormData();
    body.set('payload_json', JSON.stringify({ ...post, attachments: all.map((f, id) => ({ id, filename: f.name, description: f.alt })) }));
    all.forEach((f, i) => body.set(`files[${i}]`, new Blob([f.data], { type: f.type }), f.name));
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

async function download(date) {
  const r = await fetch(videoUrl(date), { signal: AbortSignal.timeout(DOWNLOAD_TIMEOUT) });
  if (!r.ok) throw new Error(`the video couldn’t be loaded: ${r.status}`);
  return r.arrayBuffer();
}

// The first page of the Instagram album: the video, or the picture if there's no video. Null while it's still being made.
async function firstPage(env, { date, decided_at: decided }, now) {
  const saved = await env.DB.prepare('SELECT video, picture FROM instagram_posts WHERE date = ?').bind(date).first();
  // Only says yes for the first 25 minutes, so a video that won't download or that Discord refuses gives way to the picture.
  const video = await useVideo(env, date, saved?.video, (now - new Date(decided)) / 60_000);
  if (video === null) return null;
  const [[, alt]] = pages(date);
  if (video) return { name: `${date}.mp4`, type: 'video/mp4', alt, data: await download(date) };
  return { name: `${date}.jpg`, type: 'image/jpeg', alt, data: saved?.picture ? Buffer.from(saved.picture, 'base64') : await makePicture(env, date) };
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
    const file = ride && await firstPage(env, ride, now);
    if (!file) return;
    // Saved before posting, so trouble with the database can't make it post again every 10 minutes.
    // No row back means another run got here first.
    const mine = await env.DB.prepare(
      'INSERT INTO discord_posts (date, posted_at) VALUES (?, ?) ON CONFLICT(date) DO NOTHING RETURNING date',
    ).bind(date, now.toISOString()).first();
    if (!mine) return;
    try {
      // Local dev and tests swap in their own env.DISCORD, so they never post for real.
      await (env.DISCORD ?? webhook)(env.DISCORD_WEBHOOK, message(env, ride.low_f), file);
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
