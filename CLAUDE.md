# High Low Ride

A Cloudflare Worker and a static page that say whether tonight's ride is on, live at highlow.bike. Agents write, test, review and merge all the code. The owner says what to build and doesn't check each change first, so nobody catches what you miss. **Merging to `main` puts it live.**

## Rules

1. **Work in your own worktree**, never in the main checkout. Other agents are working at the same time.
2. **Test by hand before you merge.** Run the app and use the change yourself. Passing tests aren't enough.
3. **Get an independent review.** The `reviewer` agent must approve the change before it's merged. One review per round of changes; small edits after approval don't need another.
4. **Merge only when the tests have passed on GitHub and the reviewer has approved,** then check the live site. Some changes also need the owner's yes: see step 6 of the workflow.
5. **Never change production any other way.** No `wrangler deploy`, `wrangler secret put`, `wrangler rollback`, changes to the live database or pushes to `main`. The merge does the deploying.
6. **Nothing new that costs money, and no new dependency or outside service,** without the owner's yes.
7. **The repository is public.** Never commit secrets, email addresses, or the data files `stations/` makes: they pinpoint people's homes.

[docs/workflow.md](docs/workflow.md) has the steps. Read it before you change anything.

## Commands

- `npm run dev`: the app at http://localhost:8787, or the next free port, which it prints. Needs Node 24 or newer, nothing to install. It uses a made-up Resend and a local database, `.dev.db`.
- `npm test`: all the tests, in under a second.

## Where things go

| Path | What's there |
|---|---|
| `src/worker.js` | Routes and the scheduled job only. No logic |
| `src/config.js` | The ride's place, times and limits, the text number and the email list's ID |
| `src/decide.js` | Forecast, the once-a-day call and its history |
| `src/email.js` | Signups, CAPTCHA and emails |
| `src/resend.js` | Requests to Resend, which sends the emails and keeps the list |
| `src/rsvp.js` | RSVPs, their count, and the total kept for each past ride |
| `src/text.js` | Text alerts, sent through Zapier |
| `src/discord.js` | The Discord post on ride days: the same video or picture as Instagram's, and the same caption with an RSVP link |
| `src/instagram.js` | The Instagram post on ride days: its account, pages and caption |
| `src/video.js` | Having GitHub make that post's video, and checking that it's there |
| `public/` | The page. Plain HTML, CSS and JavaScript, no build step |
| `migrations/` | Database changes, numbered, each run once. Never edit one that's on `main` |
| `test/` | Tests for `decide.js`, `email.js`, `resend.js`, `rsvp.js`, `text.js`, `discord.js` and `instagram.js`, one file each. `instagram.test.js` covers `video.js` too |
| `dev.mjs`, `local-db.mjs`, `local-resend.mjs`, `preview.js` | Local only, never deployed |
| `social/` | Profile picture for social media accounts, and the scripts that make the Instagram video, `public/instagram/` and the “What is the High Low Ride?” album, and the one that posts that album. The site doesn't use them, but `.github/workflows/video.yml` runs `video.mjs` |
| `stations/` | Python research that picked the limits. The site doesn't use it |

## Conventions

- One subject per file. A new subject gets a new file in `src/` with its own test file.
- Look for an existing function before writing one. Each fact or rule has one home; import it.
- The place, times and limits in `src/config.js` are repeated as text in `public/index.html`, `public/app.js`, `src/instagram.js` and the README, and the place and times in `src/email.js`, `public/instagram.html`, the Zapier message in the README and `social/post-intro.mjs` too. The pictures in `public/instagram/` repeat them as well, so when the page's sections about the ride or what a High Low is change, remake those and update their alt text in `src/instagram.js`. Until that's fixed, search for the old value everywhere and change all of them together.
- Pass `now` and `db` in as arguments, as `src/` does, so tests can control them.
- Comments say why, not what. Update the README and this file in the same change that makes them wrong.
- What a deploy does, and what to do for migrations, secrets and settings, is under "Deploys" in [README.md](README.md).
