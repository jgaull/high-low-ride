// Makes the animated first page of the Instagram album: public/instagram.html, recorded for 8 seconds.
// .github/workflows/video.yml runs it on ride days. To try it: node social/video.mjs 2026-12-31 out.mp4 http://localhost:8787
// Needs Google Chrome and ffmpeg.
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { withPage } from './chrome.mjs';

const [date, out, site = 'https://highlow.bike'] = process.argv.slice(2);
if (!/^\d{4}-\d\d-\d\d$/.test(date ?? '') || !out) throw new Error('Usage: node social/video.mjs <date, like 2026-12-31> <file to write> [site]');
const FPS = 30, SECONDS = 8, WIDE = 1080, HIGH = 1350;

const ffmpeg = spawn('ffmpeg', ['-v', 'error', '-y', '-f', 'image2pipe', '-c:v', 'mjpeg', '-framerate', String(FPS), '-i', '-',
  '-vf', 'scale=in_range=pc:out_range=tv:out_color_matrix=bt709,format=yuv420p', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709',
  '-c:v', 'libx264', '-profile:v', 'high', '-crf', '18', '-movflags', '+faststart', out], { stdio: ['pipe', 'inherit', 'inherit'] });
const finished = new Promise((resolve, reject) => {
  ffmpeg.once('error', reject);
  ffmpeg.once('exit', (code) => (code === 0 ? resolve() : reject(new Error(`ffmpeg stopped with ${code}`))));
});
finished.catch(() => {});
ffmpeg.stdin.on('error', () => {}); // `finished` has the reason

try {
  await withPage({
    url: `${site}/instagram?date=${date}`, width: WIDE, height: HIGH, ready: "document.body?.dataset.ready === ''",
    // The page's clock only moves when we say, one frame at a time, so the video is smooth however slow the machine is.
    before: 'let frames = []; window.requestAnimationFrame = (f) => frames.push(f); window.tick = (ms) => { const now = frames; frames = []; for (const f of now) f(ms); };',
  }, async ({ page, run }) => {
    // The page holds the sun still for the picture. Here it sinks, like on the site.
    await run("document.head.insertAdjacentHTML('beforeend', '<style>.sun { animation:sink 5s cubic-bezier(.2,.7,.2,1) both !important; }</style>')");
    // Riders loop every 34 seconds. Starting 30 in puts them further left, so they cross the picture instead of leaving it.
    await run('for (let ms = 50; ms <= 30000; ms += 50) tick(ms);');
    for (let i = 0; i < FPS * SECONDS; i++) {
      const ms = (i * 1000) / FPS;
      await run(`tick(${30000 + ms}); for (const a of document.getAnimations()) { a.pause(); a.currentTime = ${ms}; }`);
      const { data } = await page('Page.captureScreenshot', { format: 'jpeg', quality: 95 });
      if (!ffmpeg.stdin.write(Buffer.from(data, 'base64'))) await Promise.race([once(ffmpeg.stdin, 'drain'), finished]);
    }
  });
  ffmpeg.stdin.end();
  await finished;
  console.log(out);
} catch (e) {
  ffmpeg.kill();
  throw e;
}
