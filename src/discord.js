import { RIDE } from './config.js';
import { localTime } from './decide.js';
import { site } from './email.js';

export const message = (env) => `**The ride is on tonight!** Meet at ${RIDE.place}. Details and RSVP: ${site(env)}`;

// Anyone with the webhook's address can post to the channel, so it must never end up in an error or the logs.
async function webhook(address, body) {
  let r;
  try {
    const url = new URL(address);
    url.searchParams.set('wait', 'true'); // without this, Discord says yes before it has saved the message
    r = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'User-Agent': 'DiscordBot (https://highlow.bike, 1)' }, // the format Discord asks for
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(15000),
    });
  } catch (e) {
    throw new Error(`no answer from Discord (${e.name})`); // e.message can repeat the address
  }
  if (!r.ok) throw new Error(`Discord answered ${r.status}`);
}

// Runs every 10 minutes. Never throws.
export async function postToDiscord(env, now = new Date()) {
  if (!env.DISCORD_WEBHOOK) return;
  try {
    const { date, hour } = localTime(now);
    if (hour >= RIDE.lastEmailHour) return;
    // Saved before posting, so trouble with the database can't make it post again every 10 minutes.
    // No row back means there's no ride or it's already posted.
    const due = await env.DB.prepare(
      `INSERT INTO discord_posts (date, posted_at) SELECT date, ? FROM decisions WHERE date = ? AND ride = 1
       ON CONFLICT(date) DO NOTHING RETURNING date`,
    ).bind(now.toISOString(), date).first();
    if (!due) return;
    try {
      // Local dev and tests swap in their own env.DISCORD, so they never post for real.
      await (env.DISCORD ?? webhook)(env.DISCORD_WEBHOOK, { content: message(env), allowed_mentions: { parse: [] } });
    } catch (e) {
      // If Discord posted it but its answer got lost, the retry posts twice. That beats not posting at all.
      console.error('Discord post failed:', e.message);
      await env.DB.prepare('DELETE FROM discord_posts WHERE date = ?').bind(date).run()
        .catch((e2) => console.error('Discord won’t be tried again today, because the database failed too:', e2.message));
    }
  } catch (e) {
    console.error('Checking for a Discord post failed, will retry:', e.message);
  }
}
