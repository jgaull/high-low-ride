// Makes the pages of the Instagram album that are the same every time, from the site's own sections, so the words have
// one home. Start the site with `npm run dev`, then run this with the address it printed: node social/slides.mjs http://localhost:8787
// Needs Google Chrome. Set CHROME to its path if it's not in the usual place on a Mac.
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const site = process.argv[2] ?? 'http://localhost:8787';
const slides = ['ride', 'what', 'rare']; // each is the class of a section in public/index.html
// Half of 1080 by 1350, drawn at double size, which is about how big it looks on a phone.
const WIDE = 540, HIGH = 675;
const css = `
  body > :not(main), section, .source a { display:none !important; }
  main { margin:0; padding:0; }
  a { text-decoration:none; }
  .slide { display:flex !important; flex-direction:column; justify-content:center; align-items:stretch; gap:0; width:${WIDE}px; height:${HIGH}px; padding:34px 38px !important; }
  .slide h2 { font-size:45px; }
  .slide h2 + p { margin-top:12px; font-size:19px; line-height:1.4; font-weight:600; }
  .slide .cards { gap:10px; margin-top:22px; }
  .slide .cards > div { grid-template-columns:136px minmax(0,1fr); gap:14px; padding:12px 18px; }
  .slide .cards b { font-size:29px; }
  .slide .cards p { text-wrap:balance; font-size:16px; line-height:1.35; }
  .slide .cards strong { font-size:20px; }
  .slide.what h2 { font-size:58px; }
  .slide.what h2 + p { font-size:22px; }
  .slide.what .cards { gap:14px; margin-top:30px; }
  .slide.what .cards > div { padding:24px 22px; }
  .slide.what .cards b { font-size:36px; }
  .slide.what .cards p { font-size:21px; }
  .slide.rare h2 { font-size:54px; }
  .slide.rare h2 + p { font-size:22px; }
  .slide figure { margin-top:28px; }
  .slide figcaption { font-size:18px; }
  .slide .bars { height:250px; }
  .slide .bars div { font-size:15px; }
  .slide .source { margin-top:22px; font-size:11.5px; line-height:1.4; }`;

const profile = mkdtempSync(join(tmpdir(), 'slides-'));
const chrome = spawn(process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  ['--headless', `--user-data-dir=${profile}`, '--hide-scrollbars', '--force-color-profile=srgb', '--remote-debugging-pipe', 'about:blank'],
  { stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'] });
const gone = new Promise((resolve, reject) => { chrome.once('exit', resolve); chrome.once('error', reject); });
gone.catch(() => {});

// Chrome's debugging protocol: JSON messages with a zero byte after each one.
const waiting = new Map();
let id = 0, rest = '';
chrome.stdio[4].setEncoding('utf8').on('data', (chunk) => {
  const messages = (rest + chunk).split('\0');
  rest = messages.pop();
  for (const m of messages.map((x) => JSON.parse(x))) { waiting.get(m.id)?.(m); waiting.delete(m.id); }
});
const send = (method, params = {}, sessionId) => Promise.race([
  new Promise((resolve, reject) => {
    waiting.set(++id, (m) => (m.error ? reject(new Error(`${method}: ${m.error.message}`)) : resolve(m.result)));
    chrome.stdio[3].write(`${JSON.stringify({ id, method, params, sessionId })}\0`);
  }),
  gone.then(() => { throw new Error('Chrome closed early'); }),
]);

try {
  const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
  const page = (method, params) => send(method, params, sessionId);
  const run = async (expression) => {
    const r = await page('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
    return r.result.value;
  };
  await page('Emulation.setDeviceMetricsOverride', { width: WIDE, height: HIGH, deviceScaleFactor: 2, mobile: false });
  const { errorText } = await page('Page.navigate', { url: site });
  if (errorText) throw new Error(`${site} didn't open: ${errorText}`);
  const ready = "document.readyState === 'complete' && !!document.querySelector('#months .bars')";
  for (let i = 0; !(await run(ready)); i++) {
    if (i > 50) throw new Error('The page never finished loading');
    await new Promise((r) => setTimeout(r, 200));
  }
  await run(`document.head.insertAdjacentHTML('beforeend', ${JSON.stringify(`<style>${css}</style>`)})`);
  for (const name of slides) {
    const problem = await run(`(async () => {
      document.querySelector('.slide')?.classList.remove('slide');
      const s = document.querySelector('section.${name}');
      s.classList.add('slide');
      scrollTo(0, 0);
      await document.fonts.ready;
      if (![...document.fonts].some((f) => f.family.includes('Caprasimo') && f.status === 'loaded')) return 'the fonts did not load';
      const box = s.getBoundingClientRect(), pad = 30;
      const out = [...s.querySelectorAll('h2, p:not(.source a), .cards > div, .bars')].filter((e) => {
        const r = e.getBoundingClientRect();
        return r.width && (r.top < box.top + pad || r.bottom > box.bottom - pad || r.right > box.right - pad || e.scrollWidth > e.clientWidth + 1);
      });
      return out.length ? 'this does not fit: ' + out[0].textContent : '';
    })()`);
    if (problem) throw new Error(`${name}: ${problem}`);
    const { data } = await page('Page.captureScreenshot', { format: 'jpeg', quality: 90, clip: { x: 0, y: 0, width: WIDE, height: HIGH, scale: 1 } });
    writeFileSync(new URL(`../public/instagram/${name}.jpg`, import.meta.url), Buffer.from(data, 'base64'));
    console.log(`public/instagram/${name}.jpg`);
  }
} finally {
  chrome.kill();
  await gone.catch(() => {});
  rmSync(profile, { recursive: true, force: true, maxRetries: 5 });
}
