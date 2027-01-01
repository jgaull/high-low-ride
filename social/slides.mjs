// Makes the pages of the Instagram album that are the same every time. The first two come from the site's own
// sections, so their words have one home. Start the site with `npm run dev`, then run this with the address it printed: node social/slides.mjs http://localhost:8787
// Needs Google Chrome.
import { fileURLToPath } from 'node:url';
import { makeCards } from './cards.mjs';

const file = (name) => fileURLToPath(new URL(`../public/instagram/${name}.jpg`, import.meta.url));
await makeCards({
  site: process.argv[2] ?? 'http://localhost:8787',
  slides: { ride: file('ride'), what: file('what'), next: file('next') },
  last: { title: 'Can’t make it?', line: 'Join the next High Low Ride.', label: 'Learn more at' },
});
