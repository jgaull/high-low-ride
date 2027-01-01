import { RIDE, TEXT_NUMBER } from './config.js';
import { localTime } from './decide.js';
import { FROM } from './email.js';
import { send } from './resend.js';

// Texts go through Zapier and Text-Em-All, which keep the phone numbers. We only email Zapier once per ride,
// and it texts the whole group. See "Text alerts" in the README.
// The page hides the number until the setting is there, so nobody signs up for texts that won't come.
export const textNumber = (env) => (env.ZAPIER_EMAIL ? TEXT_NUMBER : null);

// Runs every 10 minutes, before the ride emails, so a long email list can't use up the day's sends first.
// A failure here must never stop those emails.
export async function alertTexts(env, now = new Date()) {
  if (!textNumber(env)) return;
  const { date, hour } = localTime(now);
  if (hour >= RIDE.lastEmailHour) return;
  try {
    const due = await env.DB.prepare(
      'SELECT 1 FROM decisions WHERE date = ? AND ride = 1 AND date NOT IN (SELECT date FROM text_alerts)',
    ).bind(date).first();
    if (!due) return;
    // The text itself is written in Zapier, not here, so a leaked address can't be used to text people anything else.
    const email = { from: FROM, to: env.ZAPIER_EMAIL, subject: `Ride on ${date}`, text: 'The ride is on. Zapier texts the group when this arrives.' };
    await send(env, email, `text/${date}`);
    await env.DB.prepare('INSERT INTO text_alerts (date, sent_at) VALUES (?, ?) ON CONFLICT(date) DO NOTHING').bind(date, now.toISOString()).run();
  } catch (e) {
    console.error('Text alert failed, will retry:', e.message);
  }
}
