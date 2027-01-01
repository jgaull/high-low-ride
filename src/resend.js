import { EMAIL_LIST } from './config.js';

// Resend sends the emails and keeps the list of addresses, so our own database never has to.
// Local dev and tests swap in their own env.RESEND, so they never reach the real one.
async function api(env, method, path, body, key) {
  if (!env.RESEND_API_KEY) throw new Error('RESEND_API_KEY is not set');
  // Resend's docs say it refuses requests without a User-Agent, and Cloudflare doesn't add one.
  const r = await fetch(`https://api.resend.com${path}`, {
    method,
    headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json', 'User-Agent': 'highlow.bike', ...(key && { 'Idempotency-Key': key }) },
    body: body && JSON.stringify(body),
    signal: AbortSignal.timeout(15000),
  });
  // Only the status: Resend's message can repeat the address, which doesn't belong in our logs.
  if (!r.ok) throw Object.assign(new Error(`Resend answered ${r.status}`), { status: r.status });
  return r.json();
}
const resend = (env, ...request) => (env.RESEND ?? api)(env, ...request);

// For one person. Resend ignores a repeat of the same key for 24 hours, so a retry can't send twice.
export const send = (env, email, key) => resend(env, 'POST', '/emails', email, key);

// For the whole list. Repeat keys don't work here, but a draft can only go out once.
export const draft = async (env, email) => (await resend(env, 'POST', '/broadcasts', { ...email, segment_id: EMAIL_LIST })).id;
export const isDraft = async (env, id) => (await resend(env, 'GET', `/broadcasts/${id}`)).status === 'draft';
export const sendDraft = (env, id) => resend(env, 'POST', `/broadcasts/${id}/send`);

// Takes an address or Resend's ID. Someone who's already gone is fine: false means there was nobody to remove.
export async function removeFromList(env, who) {
  try {
    await resend(env, 'DELETE', `/contacts/${encodeURIComponent(who)}`);
    return true;
  } catch (e) {
    if (e.status !== 404) throw e;
    return false;
  }
}

// Removing them first means someone who unsubscribed before is back on, whatever Resend does with a repeat.
// `rider` is a random ID for the RSVP link in their emails. See rsvp.js.
export async function addToList(env, email) {
  await removeFromList(env, email);
  const contact = { email, unsubscribed: false, properties: { rider: crypto.randomUUID() }, segments: [{ id: EMAIL_LIST }] };
  return (await resend(env, 'POST', '/contacts', contact)).id;
}

export const canReadList = (env) => resend(env, 'GET', `/contacts?segment_id=${EMAIL_LIST}&limit=1`).then(() => true, () => false);

// Resend only marks people as unsubscribed. We said they're off the list, so delete them.
// The limits keep this under Cloudflare's 50 outside requests per run, unless people are being moved in the same run.
// Then it can fail, and anyone left over is picked up next time.
export async function deleteUnsubscribed(env) {
  const gone = [];
  let after = '';
  for (let i = 0; i < 15; i++) {
    const { data, has_more } = await resend(env, 'GET', `/contacts?segment_id=${EMAIL_LIST}&limit=100${after}`);
    gone.push(...data.filter((c) => c.unsubscribed));
    if (!has_more || !data.length) break;
    after = `&after=${data.at(-1).id}`;
  }
  for (const { id } of gone.slice(0, 20)) await removeFromList(env, id);
}
