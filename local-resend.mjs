// A stand-in for Resend, for local dev and tests. Keeps the list in memory and hands each email to `deliver`.
import { randomUUID } from 'node:crypto';

export function localResend(deliver) {
  const contacts = new Map(); // by ID
  const broadcasts = new Map();
  const fail = (status) => { throw Object.assign(new Error(`Resend answered ${status}`), { status }); };
  const find = (who) => contacts.get(who) ?? [...contacts.values()].find((c) => c.email === who);

  const resend = async (_env, method, path, body, key) => {
    const { pathname, searchParams } = new URL(path, 'http://resend');
    const [, kind, who, action] = pathname.split('/').map(decodeURIComponent);
    const request = `${method} ${kind}${action ? `/${action}` : ''}`;
    if (request === 'POST emails') {
      await deliver({ ...body, key });
      return { id: randomUUID() };
    }
    if (request === 'POST contacts') {
      if (find(body.email)) fail(409);
      const contact = { id: randomUUID(), ...body };
      contacts.set(contact.id, contact);
      return { id: contact.id };
    }
    if (request === 'DELETE contacts') {
      if (!find(who)) fail(404);
      contacts.delete(find(who).id);
      return { deleted: true };
    }
    if (request === 'GET contacts') {
      const all = [...contacts.values()].filter((c) => c.segments.some((s) => s.id === searchParams.get('segment_id')));
      const start = all.findIndex((c) => c.id === searchParams.get('after')) + 1;
      const end = start + Number(searchParams.get('limit'));
      return { data: all.slice(start, end), has_more: end < all.length };
    }
    if (request === 'POST broadcasts') {
      const broadcast = { id: randomUUID(), status: 'draft', ...body };
      broadcasts.set(broadcast.id, broadcast);
      return { id: broadcast.id };
    }
    const broadcast = broadcasts.get(who) ?? fail(404);
    if (request === 'GET broadcasts') return broadcast;
    if (request === 'POST broadcasts/send') {
      if (broadcast.status !== 'draft') fail(400);
      broadcast.status = 'sent';
      for (const c of contacts.values()) {
        if (c.unsubscribed || !c.segments.some((s) => s.id === broadcast.segment_id)) continue;
        const fill = (text) => text.replaceAll('{{{contact.rider|unknown}}}', c.properties.rider)
          .replaceAll('{{{RESEND_UNSUBSCRIBE_URL}}}', `https://resend.example/unsubscribe/${c.id}`);
        await deliver({ ...broadcast, to: c.email, text: fill(broadcast.text), html: fill(broadcast.html) });
      }
      return { id: broadcast.id };
    }
    return fail(405);
  };
  return Object.assign(resend, { contacts, broadcasts });
}
