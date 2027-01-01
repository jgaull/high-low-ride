# High Low Ride

A page that says whether tonight's ride is on. It's on when the next day's low at Duboce Park is forecast at 58°F or warmer, with sustained wind of 8 mph or less and a chance of rain of 30% or less. Rain and wind are checked for 8 to 11 p.m.

Temperature and rain come from the National Weather Service. Wind comes from Open-Meteo, which is free for non-commercial use and asks for a credit on the page. The limits were tested on its archive, so changing the wind source means testing them again.

- `src/config.js`: place, coordinates, temperature, rain and wind limits, and decision times. The place, times and limits also appear as text in `public/index.html`, `public/app.js`, `src/instagram.js` and the pictures in `public/instagram/`, and the place and times in `src/email.js`, `public/instagram.html` and `social/post-intro.mjs`.
- `src/decide.js`: the forecast check and the once-a-day lock. If the weather service is down at 8 a.m., the call uses the last forecast, as long as it’s less than 24 hours old. Without one there’s no ride, and the page says “Uh-oh” until midnight. A forecast that comes in after 8 doesn’t change that.
- The `forecast_history` table keeps the 8 a.m. forecast for every night ahead, one row per night. Nothing reads it yet. It’s there so that, matched with the `decisions` table, it can show how often a forecast some days out turned into a ride.
- `src/email.js`: signups, and the email that goes out when the ride is on.
- `src/resend.js`: everything we ask of Resend, which sends the emails and keeps the list. See “Email list” below.
- `src/text.js`: tells Zapier to text the group when the ride is on. See “Text alerts” below.
- `src/discord.js`: the Discord post that goes out when the ride is on. See “Discord” below.
- `src/rsvp.js`: the RSVP button and its count, which only show when the ride is on. People are told apart by a random ID in a cookie, or by their link in the ride email, so someone using two devices without the link counts twice. No names are kept, and each night’s RSVPs are deleted the next day. Only the total stays, in the `ride_counts` table, one row per ride. Nothing on the site reads it. A ride without a row had no RSVPs, or was before we started counting in January 2027.
- `src/instagram.js`: the Instagram post that goes out when the ride is on. See “Instagram” below.
- `src/video.js`: has GitHub make the video for that post, and checks whether it’s there yet.
- `public/`: the page and its animated scene. Before the call, or when there’s no ride, the background shows tonight’s forecast by the same limits: rainy, foggy if it’s only too cold or windy, or a nice day if nothing’s wrong.
- `social/`: the profile picture for social media accounts, and the scripts that make the Instagram video and pictures and post the “What is the High Low Ride?” album (see “Instagram” below). The website doesn’t use them. To change the profile picture, edit `profile.svg`, then run `rsvg-convert -w 1024 social/profile.svg -o social/profile.png` (from librsvg) to make the picture you upload.
- `stations/`: the scripts used to pick the limits from past weather. The website doesn’t use them, and their downloaded data isn’t included.

Agents working on this start with [CLAUDE.md](CLAUDE.md) and [docs/workflow.md](docs/workflow.md).

## Run it

`npm run dev`, then open the address it prints, usually http://localhost:8787. Needs Node 24 or newer and no installs.
The switch at the bottom of the page shows the real call, a ride day, a no-ride day, the undecided look before 8 a.m. or the “Uh-oh” look when it’s past 8 and there’s no forecast. The no-ride and undecided looks have a second switch for tonight’s weather. All but the real call use made-up weather. The local server adds it from `preview.js`, so it never goes online. If you first start the server after 8 a.m., the real call is “Uh-oh” for the rest of the day.
`npm test` checks the lock, the emails, the texts, the RSVPs, and the Discord and Instagram posts. The local server prints emails, Discord posts and Instagram posts in the terminal instead of sending them, and forgets its email list when it stops. Open `/instagram?date=2026-12-31` to see the picture for a date.

## Put it online (Cloudflare)

1. `npx wrangler login`
2. `npx wrangler d1 create high-low-ride`, then paste the ID it prints into `wrangler.jsonc`
3. `npx wrangler d1 migrations apply high-low-ride --remote`
4. For emails, make a free [Resend](https://resend.com) account with two-factor sign-in and verify `highlow.bike` there. Make a segment for the list and put its ID in `EMAIL_LIST` in `src/config.js`. Add a contact property called `rider`, a string. Then make an API key with full access. That's the `RESEND_API_KEY` secret. The sender address is at the top of `src/email.js`.
5. For the signup form's CAPTCHA, make a free Turnstile widget for `highlow.bike` in the Cloudflare dashboard. Put its site key in `data-sitekey` in `public/index.html`, and keep its secret key. That's the `TURNSTILE_SECRET_KEY` secret.
6. `npx wrangler deploy --secrets-file <file>` the first time, with both secrets as `NAME=value` lines in a file outside this folder. (Cloudflare can't check for secrets on a site that doesn't exist yet.) This also connects highlow.bike (set in `wrangler.jsonc`; use your own domain if you copy this)

## Email list

Resend keeps the addresses; our database never does. Until someone confirms, their address is only in the link we email them, encrypted. All we save is a scrambled code for a day, so nobody gets more than one confirmation email a day.

On a ride day we make one draft in Resend (a “broadcast”) and send it, and Resend emails everyone. Someone who confirms after it went out gets the next one. Resend adds each person’s unsubscribe link and has its own unsubscribe page, which you can style in its settings. It only marks people as unsubscribed, so at 3 a.m. we delete them.

Each person in Resend has a `rider` property, a random ID that goes in their RSVP link so they count once across devices.

The Resend key can read the whole list, so treat it like the list itself. Changing it breaks confirm links that haven’t been used yet, and those people have to sign up again.

## Text alerts

Off until the secret below is set. Text-Em-All sends the texts and keeps the phone numbers; this site never sees them. It needs a Text-Em-All account with a registered number.

**Signup** is Text-Em-All’s own feature, without Zapier. Make a group called `High Low Ride`, turn on its join reply and set its join keyword to `JOIN RIDE` (keywords have to start with JOIN). Anyone who texts that is added and gets the reply: `High Low Ride: You're in! We'll text you when the ride is on, about 12 times a year. Reply STOP to stop.`

**Ride alert** is a Zap. Trigger: Email by Zapier, New Inbound Email. Action: Text-Em-All, Send Broadcast, to the group. The message is typed into the Zap: `High Low Ride: Tonight we ride! Meet at Duboce Park (Duboce & Steiner) at 7:30 p.m., roll out at 8. RSVP: highlow.bike Reply STOP to stop`. If the place or times change, change it there too. Each ride uses one of Zapier’s 100 free tasks a month.

Keep both messages under 160 plain characters, or each one costs double. Text-Em-All charges for every text it sends, join replies included.

Then run `npx wrangler secret put ZAPIER_EMAIL` with the address the Zap gives you. Anyone who has it can set off a text to the whole group, so treat it like a password. It isn’t in `wrangler.jsonc`, because the site works without it. To turn texts off, delete it.

The number is `TEXT_NUMBER` in `src/config.js`.

## Discord

Off until the secret below is set. On a ride day the Worker posts once to one Discord channel, with the first page and the caption of the Instagram post (see “Instagram” below): the video if that’s set up, or else the picture. Only the RSVP part of the caption differs, because links work in Discord. It works without Instagram being set up. It goes out as soon as that’s ready: a few minutes after 8 a.m. with the picture, or up to half an hour after with the video. If anything fails, it tries again every 10 minutes until 7 p.m., with the picture once it’s 25 minutes after the call. If Instagram turns the video down, Discord may already have it while Instagram gets the picture, and the other way around. The post never pings anyone; people who want an alert can turn on notifications for the channel. It’s free.

To set it up, open the channel’s settings in Discord, then Integrations → Webhooks → New Webhook. The name and picture you give it are what the posts show. Copy its URL, then run `npx wrangler secret put DISCORD_WEBHOOK` and paste it in. Set before 7 p.m. on a ride day, it posts within 10 minutes.

Anyone who has the URL can post to the channel, so treat it like a password. It isn’t in `wrangler.jsonc`, because the site works without it. To turn posts off, delete the secret. If the URL leaks, delete the webhook in Discord and make another.

The page’s “Join” card links to the server with an invite in `public/index.html`. An invite there has to be one that never expires and has no limit on uses.

## Instagram

Off until the secret below is set. Each post is an album of four pages. Only the first changes: it has the date on it, and it’s a video if that’s set up (see “The video” below) or else a picture.

On a ride day, unless the first page is a video, the Worker makes the first picture, gives it an address on this site, and Instagram downloads it from there. The picture is a screenshot of `public/instagram.html` with the day's date on it, taken by Cloudflare's [Browser Run](https://developers.cloudflare.com/browser-run/). The free plan includes 10 minutes of it a day and stops rather than charging for more. The Discord post uses the same picture, and whichever post needs it first makes it. It sits in the database until the Instagram post is up, or until the next one is made if Instagram is off, never posts, or posted before Discord did.

The other three are in `public/instagram/`: two made from the page's own sections about the ride and about what a High Low is, and one that sends people who can't make it to highlow.bike. Links in posts can't be tapped, so keep the address in the account's bio. **If either section changes, including the limits in it, remake them:** start the site, then run `node social/slides.mjs` with the address it printed. Needs Google Chrome. Then update their descriptions for blind people, `pages` in `src/instagram.js`, to match.

### The video

Off until the secret below is set. When a ride is called, `src/video.js` starts a job on GitHub (`.github/workflows/video.yml`). The job opens `/instagram` on the live site in Chrome, records 8 seconds with ffmpeg, checks the result, and adds it to this repository’s `instagram` release as `2026-12-31.mp4`. Each video replaces the last. GitHub Actions is free for public repositories.

The Worker looks for that day’s file every 10 minutes, and makes the album only once the file is there and Instagram has processed it. The picture goes out instead if the file isn’t there 25 minutes after the call, or if Instagram rejects the video or still hasn’t processed it an hour after the call.

The job has no timer on purpose. GitHub turns timers off in public repositories after 60 days without activity, and has blocked a popular tool for getting around that.

To set it up, make a [fine-grained token](https://github.com/settings/personal-access-tokens/new) on GitHub with access to only this repository and one permission, Actions: Read and write. Then run `npx wrangler secret put GITHUB_TOKEN`. When the token expires, posts go back to the picture until you make another. To turn videos off, delete the secret.

To see one without posting it: start the site, then run `node social/video.mjs 2026-12-31 out.mp4` followed by the address it printed. Needs Google Chrome and ffmpeg.

### The “What is the High Low Ride?” album

A separate album that isn’t about any one ride, for when the account needs something to show: a sunset video, what a High Low is, how rare it is, and where to sign up. Most of its words come from the page’s own sections; the rest are at the top of `social/intro.mjs`. To remake it after the art or the words change, start the site, then run `node social/intro.mjs` with the address it printed. The files go in `social/intro/`, which isn’t in Git. Needs Google Chrome and ffmpeg.

To post it, look at the files, then run `node social/post-intro.mjs instagram` or `node social/post-intro.mjs discord` in a terminal. It asks for the Instagram token or the Discord webhook URL, which it doesn’t save, and gets the post ready. Nothing is posted until you type `post`. Instagram can only take files from a web address, so they sit on a public release of this repository, `instagram-intro`, while it runs. The caption and the descriptions for blind people are in the script, so if the words on the cards change, change those too. Posting to Instagram needs the [GitHub CLI](https://cli.github.com), signed in.

### The account

The account must be a Business or Creator account. Its name is `ACCOUNT` in `src/instagram.js`, and nothing is posted to any other. At [developers.facebook.com](https://developers.facebook.com):

1. Make an app owned by a business, with the “Manage messaging & content on Instagram” use case. Under “Permissions and features”, add `instagram_basic` and `instagram_content_publish`.
2. Under App roles, add the account as an Instagram Tester, then accept the invite on instagram.com, under Settings → Website permissions → Apps and websites.
3. Under Facebook Login for Business → Configurations, make one with a system-user token that never expires, Instagram accounts as its only asset, and those two permissions.
4. Under “API setup with Unified login”, pick that configuration, set the redirect URL to this site, and generate a token.
5. Publish the app. Until then, only people with a role on it can see its posts.

Then run `npx wrangler secret put INSTAGRAM_TOKEN`. It isn’t in `wrangler.jsonc`, because the site works without it. To turn posts off, delete it. If the token stops working, generate another and set the secret again.

## Deploys

Every push or merge to `main` goes live by itself (`.github/workflows/deploy.yml`): run the tests, apply new database migrations, deploy, then check that highlow.bike answers. If a step fails, the rest don't run and GitHub emails you. Deploys run one at a time, and one that `main` has already moved past is skipped, so old code can't replace newer code. Pull requests only run the tests (`.github/workflows/tests.yml`).

It needs two secrets on GitHub, in an environment called `production` that only allows the `main` branch (Settings → Environments). Kept only there, not also as repository secrets, no other branch can read them:

- `CLOUDFLARE_API_TOKEN`: in the Cloudflare dashboard, create a token from the “Edit Cloudflare Workers” template and add the permission Account → D1 → Edit.
- `CLOUDFLARE_ACCOUNT_ID`: shown by `npx wrangler whoami`.

What to do when a change needs more than code:

- **Database:** add the next numbered file to `migrations/`, like `0003_add_name.sql`. Local dev and the tests use the same files. Each file runs once, so never edit one that's been deployed; add another. The old code keeps running for a moment after a migration, so only add things. To remove or rename something, first deploy code that doesn't use it, then remove it in a later deploy.
- **One-time data fixes:** also a migration.
- **Secrets:** add the name to `secrets` in `wrangler.jsonc` and set the value with `npx wrangler secret put NAME` before merging. A deploy stops if one is missing.
- **Schedule, domain, and other Cloudflare settings:** change `wrangler.jsonc`. Changes made in the dashboard can be overwritten by the next deploy.
- **Anything else that has to happen on every deploy:** add a step to the workflow.

To undo a bad deploy, revert it on `main`, or run `npx wrangler rollback` for the quickest fix. Neither one undoes a migration. Don't go back to a version from before Resend kept the email list: it looks for addresses in a table that’s gone, so signups and ride emails would fail. Fix forward instead.

Resend's free plan holds 1,000 contacts, and ride emails to them are unlimited. Past that it's a monthly plan. Single emails are limited to 100 a day: that's signup confirmations and the message to Zapier.
