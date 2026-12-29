import { status, tick } from './decide.js';

export default {
  async fetch(request, env) {
    if (new URL(request.url).pathname !== '/api/status') return new Response('Not found', { status: 404 });
    return Response.json(await status(env.DB), { headers: { 'Cache-Control': 'public, max-age=60' } });
  },
  async scheduled(_event, env) {
    await tick(env.DB);
  },
};
