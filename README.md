# High Low Ride

A page that says whether tonight's ride is on. It's on when the next day's low at Duboce Park is forecast at 58°F or warmer, with sustained wind of 8 mph or less and a chance of rain of 30% or less. Rain and wind are checked for 8 to 11 p.m.

Temperature and rain come from the National Weather Service. Wind comes from Open-Meteo, which is free for non-commercial use and asks for a credit on the page. The limits were tested on its archive, so changing the wind source means testing them again.

- `src/config.js`: place, coordinates, temperature, rain and wind limits, and decision times. The place, times and temperatures also appear as text in `public/index.html` and `public/app.js`.
- `src/decide.js`: the forecast check and the once-a-day lock.
- `public/`: the page and its animated scene.
- `stations/`: the scripts used to pick the limits from past weather. The website doesn’t use them, and their downloaded data isn’t included.

## Run it

`npm run dev`, then open http://localhost:8787. Needs Node 24 or newer and no installs.
The switch at the bottom of the page shows a ride day, a no-ride day or the real call. The first two use made-up weather. It only appears on localhost; `?preview=pending` shows the look before 8 a.m.
`npm test` checks the lock.

## Put it online (Cloudflare)

First, remove the preview switch: delete `public/preview.js` and its `<script>` line in `public/index.html`.

1. `npx wrangler login`
2. `npx wrangler d1 create high-low-ride`, then paste the ID it prints into `wrangler.jsonc`
3. `npx wrangler d1 execute high-low-ride --remote --file schema.sql`
4. `npx wrangler deploy`
5. In the Cloudflare dashboard, add your domain to the `high-low-ride` Worker
