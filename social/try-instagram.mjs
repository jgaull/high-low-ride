// Tries the real posting code against the real Instagram, from your computer. It asks for the token and never saves it.
//   node social/try-instagram.mjs                    makes a private draft of the album and publishes nothing
//   node social/try-instagram.mjs --video            the same, with the video as the first page
//   add --publish to either one to really post it, marked as a test. Delete it in the app afterwards.
// Instagram downloads the pictures from a test release on GitHub, because they aren't on the live site yet.
import { Buffer } from 'node:buffer';
import { localDb } from '../local-db.mjs';
import { localTime } from '../src/decide.js';
import { post } from '../src/instagram.js';

const FILES = 'https://github.com/jgaull/high-low-ride/releases/download/instagram-test';
const video = process.argv.includes('--video'), publish = process.argv.includes('--publish');

async function askToken() {
  if (!process.stdin.isTTY) throw new Error('Run this in a terminal, so it can ask for the token.');
  process.stdout.write('Paste the Instagram token, then press Return (it stays hidden): ');
  process.stdin.setRawMode(true);
  let text = '';
  for await (const chunk of process.stdin) {
    text += chunk;
    if (/[\u0003\u0004]/.test(text)) process.exit(1); // Ctrl-C and Ctrl-D
    if (/[\r\n]/.test(text)) break;
  }
  process.stdin.setRawMode?.(false);
  console.log();
  // Some terminals wrap pasted text in control codes.
  return text.replace(/\u001b\[20[01]~/g, '').trim();
}

const token = process.env.TRY_TOKEN_FOR_TESTS ?? await askToken();
if (!token) { console.log('No token came through, so nothing was sent. Run it again, paste, then press Return.'); process.exit(1); }
console.log(`Got a token, ${token.length} characters long.`);
const { date } = localTime(new Date());
let done = false;

// Sits between the real code and Instagram: points it at the test files, and holds back the publish unless asked.
const realFetch = globalThis.fetch;
globalThis.fetch = async (url, init = {}) => {
  const path = new URL(url).pathname, body = init.body;
  const picture = body?.get?.('image_url');
  if (picture) {
    const name = picture.split('/').pop().replace(date, 'first');
    if (video && name === 'first.jpg') {
      body.delete('image_url'); body.delete('alt_text'); // videos can't have one
      body.set('media_type', 'VIDEO'); body.set('video_url', `${FILES}/first.mp4`);
    } else body.set('image_url', `${FILES}/${name}`);
  }
  if (body?.get?.('caption')) body.set('caption', `This is a test, there’s no ride tonight.\n\n${body.get('caption')}`);
  if (path.endsWith('/media_publish')) {
    done = true;
    if (!publish) { console.log('The draft is finished and Instagram is ready to publish it. Stopping here, nothing was posted.'); return Response.json({ id: 'not-posted' }); }
  }
  const started = Date.now();
  const r = await realFetch(url, init);
  const answer = await r.clone().json().catch(() => ({}));
  const what = path.endsWith('/assigned_instagram_accounts') ? 'account' : path.endsWith('/media_publish') ? 'publish' : path.endsWith('/media') ? (picture ? `page ${body.get('video_url') ?? body.get('image_url')}` : 'album') : 'album status';
  console.log(`${r.ok ? 'ok    ' : 'FAILED'} ${what}${answer.status_code ? `: ${answer.status_code}` : ''} (${Math.round((Date.now() - started) / 1000)}s)`);
  if (!r.ok && path.endsWith('/media_publish')) done = false;
  return r;
};

const env = {
  DB: localDb(), INSTAGRAM_TOKEN: token,
  BROWSER: { quickAction: async () => new Response(Buffer.from([0xff, 0xd8])) }, // the test release has the real one
};
await env.DB.prepare('INSERT INTO decisions VALUES (?, 1, 61, 0, 5, ?)').bind(date, new Date().toISOString()).run();
const noon = new Date(`${date}T20:00:00Z`); // so it also works in the evening, when the real one stops posting
console.log(`${publish ? 'This will really post' : 'Draft only'}, with ${video ? 'the video' : 'the picture'} first.`);
for (let i = 0; i < 20 && !done; i++) {
  if (i) { console.log('Waiting 15 seconds, then checking again.'); await new Promise((r) => setTimeout(r, Number(process.env.TRY_WAIT ?? 15_000))); }
  await post(env, noon);
  // The pages may need time to process, so one failure there is normal. Anything before that won't fix itself.
  const row = await env.DB.prepare('SELECT pages FROM instagram_posts WHERE date = ?').bind(date).first();
  if (!row?.pages) break;
}
console.log(done ? (publish ? 'Posted. Have a look in the app, then delete it.' : 'The test worked.') : 'The test did not finish. The reason is above.');
process.exit(done ? 0 : 1);
