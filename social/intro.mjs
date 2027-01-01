// Makes the "What is the High Low Ride?" album for Instagram, which isn't about any one ride: a video, then three
// pictures. post-intro.mjs posts it. Run it again when the site's art or words change. Start the site with `npm run dev`,
// then run this with the address it printed: node social/intro.mjs http://localhost:8787
// It writes to social/intro/, which Git ignores. Needs Google Chrome and ffmpeg.
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { makeCards } from './cards.mjs';
import { record } from './record.mjs';

const site = process.argv[2] ?? 'http://localhost:8787';
const dir = fileURLToPath(new URL('intro/', import.meta.url));
mkdirSync(dir, { recursive: true });

// The words that aren't on the site. The rest come from its sections.
const more = 'It only happens when there’s a High Low…'; // leads into the next page
const last = { title: 'Want to ride?', line: 'Get notified when it’s on.', label: 'Sign up at' };

await makeCards({ site, slides: { what: `${dir}2-what.jpg`, rare: `${dir}3-rare.jpg`, next: `${dir}4-next.jpg` }, last });

// The ride-day picture, with the site's own "What is the High Low Ride?" in place of the date and the meeting time.
const css = '.answer { margin-top:0; } h1 { font-size:114px; max-width:none; } .detail { text-wrap:balance; }';
const setup = `(async () => {
  const ride = new DOMParser().parseFromString(await (await fetch('/')).text(), 'text/html').querySelector('section.ride');
  document.getElementById('date').remove();
  document.querySelector('h1').textContent = ride.querySelector('h2').textContent;
  document.querySelector('.detail').textContent = ride.querySelector('h2 + p').textContent + '\\n' + ${JSON.stringify(more)};
  document.head.insertAdjacentHTML('beforeend', ${JSON.stringify(`<style>${css}</style>`)});
  // The top of Sutro Tower, which is hard to read over.
  if (document.querySelector('.detail').getBoundingClientRect().bottom > 535) throw new Error('the words on the video are too long');
})()`;
// The page needs a date to load, but it's gone before recording starts.
await record({ site, date: '2026-12-31', out: `${dir}1-video.mp4`, setup });
