// Makes the animated first page of the Instagram album: public/instagram.html, recorded for 8 seconds.
// .github/workflows/video.yml runs it on ride days. To try it: node social/video.mjs 2026-12-31 out.mp4 http://localhost:8787
// Needs Google Chrome and ffmpeg.
import { record } from './record.mjs';

const [date, out, site = 'https://highlow.bike'] = process.argv.slice(2);
if (!/^\d{4}-\d\d-\d\d$/.test(date ?? '') || !out) throw new Error('Usage: node social/video.mjs <date, like 2026-12-31> <file to write> [site]');
await record({ site, date, out });
