import test from 'node:test';
import assert from 'node:assert/strict';
import { localResend } from '../local-resend.mjs';
import { EMAIL_LIST } from '../src/config.js';
import { addToList, deleteUnsubscribed, draft, send, sendDraft } from '../src/resend.js';

const env = { RESEND_API_KEY: 'key' };
function answer(t, respond) {
  const calls = [];
  t.mock.method(globalThis, 'fetch', async (url, { method, headers, body }) => {
    calls.push({ url, method, key: headers['Idempotency-Key'], auth: headers.Authorization, body: body && JSON.parse(body) });
    return respond(method);
  });
  return calls;
}

test('requests look the way Resend expects', async (t) => {
  const calls = answer(t, () => Response.json({ id: 'x' }));
  await send(env, { to: 'a@example.com' }, 'once');
  await addToList(env, 'a+b@example.com');
  await sendDraft(env, await draft(env, { subject: 'Hi' }));
  assert.deepEqual(calls.map((c) => `${c.method} ${c.url.replace('https://api.resend.com', '')}`), [
    'POST /emails', 'DELETE /contacts/a%2Bb%40example.com', 'POST /contacts', 'POST /broadcasts', 'POST /broadcasts/x/send',
  ]);
  assert.deepEqual(calls.map((c) => c.key), ['once', undefined, undefined, undefined, undefined]);
  assert.equal(calls[0].auth, 'Bearer key');
  assert.deepEqual(calls[2].body.segments, [{ id: EMAIL_LIST }]);
  assert.match(calls[2].body.properties.rider, /^[0-9a-f-]{36}$/);
  assert.deepEqual(calls[3].body, { subject: 'Hi', segment_id: EMAIL_LIST });
});
test('adding someone new works though there is nobody to remove first, but other errors stop it', async (t) => {
  let status = 404;
  const calls = answer(t, (method) => (method === 'DELETE' ? Response.json({ message: 'a@example.com' }, { status }) : Response.json({ id: 'x' })));
  assert.equal(await addToList(env, 'a@example.com'), undefined);
  status = 500;
  await assert.rejects(addToList(env, 'a@example.com'), { message: 'Resend answered 500', status: 500 });
  assert.deepEqual(calls.map((c) => c.method), ['DELETE', 'POST', 'DELETE']);
  await assert.rejects(send({}, {}), /not set/);
});
test('unsubscribed people are found on every page of a long list', async () => {
  const RESEND = localResend(() => {});
  for (let i = 0; i < 250; i++) await addToList({ RESEND }, `${i}@example.com`);
  const all = [...RESEND.contacts.values()];
  for (const i of [5, 105, 249]) all[i].unsubscribed = true;
  await deleteUnsubscribed({ RESEND });
  assert.equal(RESEND.contacts.size, 247);
  assert.ok([...RESEND.contacts.values()].every((c) => !c.unsubscribed));
});
