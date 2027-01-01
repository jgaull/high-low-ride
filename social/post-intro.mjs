// Posts the "What is the High Low Ride?" album that intro.mjs makes. Run it in a terminal:
//   node social/post-intro.mjs instagram
//   node social/post-intro.mjs discord
// It asks for the Instagram token or the Discord webhook URL and never saves it. Nothing is posted until you type
// "post" at the end. For Instagram it needs the GitHub CLI: Instagram only takes files from a web address, so they sit on a release while this runs.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { createInterface } from 'node:readline/promises';
import { Writable } from 'node:stream';
import { fileURLToPath } from 'node:url';
import { webhook } from '../src/discord.js';
import { ACCOUNT, VERSION, accountId, call, pages } from '../src/instagram.js';

const where = process.argv[2];
if (!['instagram', 'discord'].includes(where)) throw new Error('Say where to post it: instagram or discord');

// Discord passes its own `signUp`, because links can be tapped there.
const caption = (signUp = 'Sign up at highlow.bike') => `What is the High Low Ride? A San Francisco group ride that celebrates warm nights in the city.

It only happens when there’s a High Low: a rare night that’s warm, dry and calm enough to shed a layer. We get about 12 a year, mostly in September and October.

When one comes, we’ll let you know at 8 a.m. that day. Meet at Duboce Park at 7:30 p.m., roll out at 8. Half riding, half chillin’. No rider left behind.

${signUp} and we’ll tell you when it’s on.`;

// The files in order, each picture with its description for blind people. Instagram takes none for videos.
const VIDEO_ALT = 'What is the High Low Ride? A San Francisco group ride that is a celebration of warm nights in the city. It only happens when there’s a High Low. Cyclists riding past a row of Victorians at sunset.';
const album = [
  ['1-video.mp4'],
  ['2-what.jpg', pages().find(([name]) => name === 'what')[1]],
  ['3-rare.jpg', 'How rare is a High Low? It only happens about 12 nights a year. A bar chart of average High Lows per month, 2016 to 2025: April 0.5, June 0.3, July 0.1, August 1.1, September 5.1, October 3.8, November 1. The other months have none.'],
  ['4-next.jpg', 'Want to ride? Get notified when it’s on. Sign up at highlow.bike.'],
];
const RELEASE = 'instagram-intro';

const path = (name) => fileURLToPath(new URL(`intro/${name}`, import.meta.url));
const gh = (...args) => execFileSync('gh', args, { encoding: 'utf8', cwd: fileURLToPath(new URL('.', import.meta.url)), stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const missing = album.find(([name]) => !existsSync(path(name)));
if (missing) throw new Error(`${missing[0]} isn't there. Make the album with intro.mjs first.`);
if (!process.stdin.isTTY) throw new Error('Run this in a terminal, so it can ask for the secret.');

let hide = false;
const screen = new Writable({ write(chunk, _, done) { if (!hide) process.stdout.write(chunk); done(); } });
// No history, or the Up arrow would show the secret.
const ask = createInterface({ input: process.stdin, output: screen, terminal: true, historySize: 0 });
// Ctrl-C ends the current or next question with an error, so the release still gets deleted.
const stop = new AbortController();
ask.on('SIGINT', () => stop.abort());

const env = {};
let token, uploaded = false;
const ready = async (id, what) => {
  for (let i = 0; i < 60; i++) {
    const { status_code: state } = await call(env, token, 'GET', `${VERSION}/${id}`, { fields: 'status_code' });
    if (state === 'FINISHED') return;
    if (state !== 'IN_PROGRESS') throw new Error(`Instagram says the ${what} is ${state}`);
    await wait(5000);
  }
  throw new Error(`Instagram is still working on the ${what} after 5 minutes`);
};

const LOOK = 'Look there before you run this again.';

async function secret(what) {
  console.log(`Paste the ${what}, then press Return. Nothing shows as you paste.`);
  hide = true;
  const text = (await ask.question('', { signal: stop.signal })).trim();
  hide = false;
  if (!text) throw new Error(`No ${what} came through. Nothing was posted.`);
  return text;
}

async function confirm(words, place) {
  console.log(`\nReady. This is the caption:\n\n${words}\n`);
  const yes = (await ask.question(`Type post to put it on ${place} now, or anything else to stop: `, { signal: stop.signal })).trim().toLowerCase() === 'post';
  if (!yes) console.log('Stopped. Nothing was posted.');
  return yes;
}

async function instagram() {
  token = await secret('Instagram token');
  const account = await accountId(env, token);

  console.log('Putting the files where Instagram can get them.');
  const repo = gh('repo', 'view', '--json', 'nameWithOwner', '--jq', '.nameWithOwner');
  // Fails if the release is already there, so two runs can't swap each other's files.
  gh('release', 'create', RELEASE, '--target', 'main', '--prerelease', '--title', 'Instagram intro album',
    '--notes', 'Here only while social/post-intro.mjs runs.', ...album.map(([name]) => path(name)));
  uploaded = true;

  console.log('Instagram is getting the pages ready. This can take a few minutes.');
  const draft = async (params) => (await call(env, token, 'POST', `${VERSION}/${account}/media`, params)).id;
  const drafts = await Promise.all(album.map(([name, alt]) => {
    const url = `https://github.com/${repo}/releases/download/${RELEASE}/${name}`;
    return draft(alt ? { image_url: url, is_carousel_item: 'true', alt_text: alt } : { media_type: 'VIDEO', video_url: url, is_carousel_item: 'true' });
  }));
  for (const [i, id] of drafts.entries()) await ready(id, album[i][0]);
  const post = await draft({ media_type: 'CAROUSEL', children: drafts.join(','), caption: caption() });
  await ready(post, 'album');

  if (await confirm(caption(), ACCOUNT)) {
    try {
      const { id } = await call(env, token, 'POST', `${VERSION}/${account}/media_publish`, { creation_id: post });
      const { permalink } = await call(env, token, 'GET', `${VERSION}/${id}`, { fields: 'permalink' }).catch(() => ({}));
      console.log(`Posted: ${permalink ?? `https://www.instagram.com/${ACCOUNT}/`}`);
    } catch (e) {
      throw new Error(`${e.message}\nIt may have gone out anyway. ${LOOK}`);
    }
  }
}

async function discord() {
  const address = await secret('Discord webhook URL');
  // Errors leave the address out, because anyone who has it can post.
  if (!/^https:\/\/(\w+\.)?discord(app)?\.com\/api\/(v\d+\/)?webhooks\/\d+\/[\w-]+$/.test(address)) throw new Error('That isn’t a Discord webhook URL. Nothing was posted.');
  const r = await fetch(address, { headers: { 'User-Agent': 'DiscordBot (https://highlow.bike, 1)' } }).catch(() => null);
  if (!r?.ok) throw new Error(`Discord didn’t accept that webhook URL (${r?.status ?? 'no answer'}). Nothing was posted.`);
  const { name } = await r.json();
  const content = caption('[Sign up](https://highlow.bike)'); // links work in Discord, like in discord.js
  const files = album.map(([file, alt]) => ({ name: file, type: file.endsWith('.mp4') ? 'video/mp4' : 'image/jpeg', alt: alt ?? VIDEO_ALT, data: readFileSync(path(file)) }));
  if (!(await confirm(content, `Discord as “${name}”`))) return;
  try {
    await webhook(address, { content, flags: 4, allowed_mentions: { parse: [] } }, files); // 4: no preview of the website
    console.log('Posted to Discord.');
  } catch (e) {
    throw new Error(`${e.message}\nIt may have gone out anyway. ${LOOK}`);
  }
}

try {
  if (where === 'discord') await discord();
  else await instagram();
} catch (e) {
  console.error(e.name === 'AbortError' ? '\nStopped. Nothing was posted.' : `\n${e.stderr || e.message}`);
  process.exitCode = 1;
} finally {
  ask.close();
  if (uploaded) {
    try { gh('release', 'delete', RELEASE, '--yes', '--cleanup-tag'); } catch { console.error(`Couldn't delete the ${RELEASE} release. Delete it on GitHub.`); }
  }
}
