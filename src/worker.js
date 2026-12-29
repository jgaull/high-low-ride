import { status, tick } from './decide.js';
import { isHuman, linkPage, notify, subscribe } from './email.js';

export default {
  async fetch(request, env) {
    const { pathname, searchParams } = new URL(request.url);
    if (pathname === '/api/status') {
      return Response.json(await status(env.DB), { headers: { 'Cache-Control': 'no-store' } });
    }
    if (pathname === '/api/subscribe' && request.method === 'POST') {
      const body = await request.json().catch(() => null);
      const code = await isHuman(env, body?.captcha) ? await subscribe(env, body.email) : 403;
      return Response.json({ ok: code === 200 }, { status: code });
    }
    if (pathname === '/confirm' || pathname === '/unsubscribe') {
      return linkPage(env, pathname.slice(1), searchParams.get('token'), request.method);
    }
    return new Response('Not found', { status: 404 });
  },
  async scheduled(_event, env) {
    await tick(env.DB);
    await notify(env);
  },
};
