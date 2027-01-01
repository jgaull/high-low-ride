import { status, tick } from './decide.js';
import { postToDiscord } from './discord.js';
import { confirmPage, isHuman, notify, subscribe, tidy } from './email.js';
import { picture, post } from './instagram.js';
import { forget, goingLink, rsvp, rsvps } from './rsvp.js';
import { alertTexts, textNumber } from './text.js';

export default {
  async fetch(request, env) {
    const { pathname, searchParams } = new URL(request.url);
    if (pathname === '/api/status') {
      return Response.json({ ...await status(env.DB), ...await rsvps(env.DB, request), textNumber: textNumber(env) }, { headers: { 'Cache-Control': 'no-store' } });
    }
    if (pathname === '/api/subscribe' && request.method === 'POST') {
      const body = await request.json().catch(() => null);
      const code = await isHuman(env, body?.captcha) ? await subscribe(env, body.email) : 403;
      return Response.json({ ok: code === 200 }, { status: code });
    }
    if (pathname === '/api/rsvp' && request.method === 'POST') return rsvp(env.DB, request);
    if (pathname.startsWith('/instagram/')) return picture(env.DB, pathname);
    if (pathname === '/going') return goingLink(env.DB, request);
    if (pathname === '/confirm') return confirmPage(env, searchParams.get('token'), request.method);
    return new Response('Not found', { status: 404 });
  },
  async scheduled(_event, env) {
    await tick(env.DB);
    await alertTexts(env);
    await notify(env);
    await tidy(env);
    await forget(env.DB);
    await postToDiscord(env);
    await post(env); // last, because Instagram can take minutes
  },
};
