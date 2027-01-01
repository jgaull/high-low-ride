import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import worker from './src/worker.js';
import { localDb } from './local-db.mjs';
import { localResend } from './local-resend.mjs';

const env = {
  DB: localDb(fileURLToPath(new URL('.dev.db', import.meta.url))),
  TURNSTILE_SECRET_KEY: '1x0000000000000000000000000000000AA', // Cloudflare's public test key, always passes
  // Made up, so the text signup shows. Nothing is ever sent to it.
  ZAPIER_EMAIL: 'zapier@example.com',
  DISCORD_WEBHOOK: 'local',
  // Discord posts are printed here instead of sent.
  DISCORD: async (_address, { content }, files) => console.log(`\n--- Discord\n${content}\n${files.map((f) => `[${f.name}, ${f.data.byteLength} bytes]`).join('\n')}\n---`),
  // Stands in for Cloudflare's way to read public/.
  ASSETS: { fetch: async (url) => new Response(await readFile(new URL(`public${new URL(url).pathname}`, import.meta.url))) },
  INSTAGRAM_TOKEN: 'local',
  // Instagram posts are printed here instead of sent.
  INSTAGRAM: async (_token, _method, path, params) => {
    if (path.endsWith('/media')) console.log(`\n--- Instagram ${params.caption ? `album\n${params.caption}` : `page: ${params.image_url}`}\n---`);
    return { id: 'local', status_code: 'FINISHED', data: [{ id: 'local', username: 'highlowridesf' }] };
  },
  // Stands in for the picture, which needs Cloudflare's browser. See the real one at /instagram?date=2026-12-31.
  BROWSER: { quickAction: async () => new Response(await readFile(new URL('public/og.jpg', import.meta.url))) },
  RESEND_API_KEY: 'made-up',
  // Emails are printed here instead of sent. The list is forgotten when the server stops.
  RESEND: localResend((email) => console.log(`\n--- Email to ${email.to}: ${email.subject}\n${email.text}\n---`)),
};
const files = { '/stations': ['../stations/map.html', 'text/html'], '/': ['index.html', 'text/html'], '/scene.js': ['scene.js', 'text/javascript'], '/preview.js': ['../preview.js', 'text/javascript'], '/app.js': ['app.js', 'text/javascript'], '/style.css': ['style.css', 'text/css'],
  '/favicon.svg': ['favicon.svg', 'image/svg+xml'], '/apple-touch-icon.png': ['apple-touch-icon.png', 'image/png'], '/og.jpg': ['og.jpg', 'image/jpeg'],
  '/instagram': ['instagram.html', 'text/html'], '/instagram-date.js': ['instagram-date.js', 'text/javascript'],
  ...Object.fromEntries(['ride', 'what', 'next'].map((name) => [`/instagram/${name}.jpg`, [`instagram/${name}.jpg`, 'image/jpeg']])) };

const server = createServer(async (req, res) => {
  const { pathname } = new URL(req.url, 'http://localhost');
  if (files[pathname]) {
    const [name, type] = files[pathname];
    const image = type.startsWith('image/');
    let body = await readFile(new URL(`public/${name}`, import.meta.url), image ? null : 'utf8').catch(() => null);
    if (body === null) return res.writeHead(404).end('Not found');
    // The design preview switch and the CAPTCHA's test key are added here only, so the live site never has them.
    if (pathname === '/') {
      body = body.replace('<script src="app.js">', '<script src="preview.js"></script>\n$&')
        .replace(/data-sitekey="[^"]*"/, 'data-sitekey="1x00000000000000000000AA"');
    }
    res.writeHead(200, { 'Content-Type': image ? type : `${type}; charset=utf-8`, 'Cache-Control': 'no-store' });
    return res.end(body);
  }
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const hasBody = !['GET', 'HEAD'].includes(req.method);
  const r = await worker.fetch(new Request(`http://localhost${req.url}`, { method: req.method, headers: req.headers.cookie ? { Cookie: req.headers.cookie } : {}, body: hasBody ? Buffer.concat(chunks) : undefined }), env);
  const headers = { 'Content-Type': r.headers.get('content-type') ?? 'text/plain' };
  for (const name of ['Location', 'Set-Cookie']) if (r.headers.has(name)) headers[name] = r.headers.get(name);
  res.writeHead(r.status, headers);
  res.end(Buffer.from(await r.arrayBuffer()));
});

// Several agents can run this at once, each in its own worktree, so a busy port means trying the next one.
// A port asked for with PORT is used as is.
const listen = (port) => new Promise((resolve, reject) => {
  server.once('error', reject);
  server.listen(port, '127.0.0.1', () => { server.off('error', reject); resolve(port); });
});
async function firstFree(port) {
  try {
    return await listen(port);
  } catch (e) {
    if (e.code !== 'EADDRINUSE' || port >= 8886) throw e;
    return firstFree(port + 1);
  }
}
env.SITE = `http://localhost:${await (process.env.PORT ? listen(Number(process.env.PORT)) : firstFree(8787))}`;
console.log(env.SITE);

await worker.scheduled({}, env);
setInterval(() => worker.scheduled({}, env), 600_000);
