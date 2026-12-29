import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import worker from './src/worker.js';
import { localDb } from './local-db.mjs';

const env = { DB: localDb(fileURLToPath(new URL('.dev.db', import.meta.url))) };
const files = { '/stations': ['../stations/map.html', 'text/html'], '/': ['index.html', 'text/html'], '/scene.js': ['scene.js', 'text/javascript'], '/preview.js': ['../preview.js', 'text/javascript'], '/app.js': ['app.js', 'text/javascript'], '/style.css': ['style.css', 'text/css'] };

createServer(async (req, res) => {
  const { pathname } = new URL(req.url, 'http://localhost');
  if (files[pathname]) {
    const [name, type] = files[pathname];
    let body = await readFile(new URL(`public/${name}`, import.meta.url), 'utf8').catch(() => null);
    if (body === null) return res.writeHead(404).end('Not found');
    // The design preview switch is added here only, so the live site never has it.
    if (pathname === '/') body = body.replace('<script src="app.js">', '<script src="preview.js"></script>\n$&');
    res.writeHead(200, { 'Content-Type': `${type}; charset=utf-8`, 'Cache-Control': 'no-store' });
    return res.end(body);
  }
  const r = await worker.fetch(new Request(`http://localhost${req.url}`), env);
  res.writeHead(r.status, { 'Content-Type': r.headers.get('content-type') ?? 'text/plain' });
  res.end(await r.text());
}).listen(8787, '127.0.0.1', () => console.log('http://localhost:8787'));

await worker.scheduled({}, env);
setInterval(() => worker.scheduled({}, env), 600_000);
