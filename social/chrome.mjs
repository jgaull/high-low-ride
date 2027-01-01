// Opens a page in Google Chrome, for the scripts here that make Instagram's pictures and video.
// Set CHROME to its path if it's not in the usual place on a Mac.
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// Calls work({ page, run }), then closes Chrome. `page` sends a command from Chrome's debugging protocol and `run`
// evaluates JavaScript in the page. `ready` is JavaScript that's true once the page can be used, and `before` runs
// ahead of the page's own scripts.
export async function withPage({ url, width, height, scale = 1, ready, before }, work) {
  const profile = mkdtempSync(join(tmpdir(), 'chrome-'));
  const chrome = spawn(process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    ['--headless', `--user-data-dir=${profile}`, '--hide-scrollbars', '--force-color-profile=srgb', '--remote-debugging-pipe', 'about:blank'],
    { stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'] });
  const gone = new Promise((resolve, reject) => { chrome.once('exit', resolve); chrome.once('error', reject); });
  gone.catch(() => {});

  // JSON messages with a zero byte after each one.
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
    await page('Page.enable');
    await page('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: scale, mobile: false });
    if (before) await page('Page.addScriptToEvaluateOnNewDocument', { source: before });
    const { errorText } = await page('Page.navigate', { url });
    if (errorText) throw new Error(`${url} didn't open: ${errorText}`);
    for (let i = 0; !(await run(ready)); i++) {
      if (i > 100) throw new Error(`${url} never finished loading`);
      await new Promise((r) => setTimeout(r, 200));
    }
    await work({ page, run });
  } finally {
    chrome.kill();
    await gone.catch(() => {});
    rmSync(profile, { recursive: true, force: true, maxRetries: 5 });
  }
}
