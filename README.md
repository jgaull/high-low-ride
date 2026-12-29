# High Low Ride

A page that says whether tonight's ride is on. It's on when the next day's low at Duboce Park is forecast at 58°F or warmer, with sustained wind of 8 mph or less and a chance of rain of 30% or less. Rain and wind are checked for 8 to 11 p.m.

Temperature and rain come from the National Weather Service. Wind comes from Open-Meteo, which is free for non-commercial use and asks for a credit on the page. The limits were tested on its archive, so changing the wind source means testing them again.

- `src/config.js`: place, coordinates, temperature, rain and wind limits, and decision times. The place, times and temperatures also appear as text in `public/index.html` and `public/app.js`.
- `src/decide.js`: the forecast check and the once-a-day lock. If the weather service is down at 8 a.m., the call uses the last forecast, as long as it’s less than 24 hours old. Without one there’s no ride, and the page says “Uh-oh” until midnight. A forecast that comes in after 8 doesn’t change that.
- `public/`: the page and its animated scene.
- `stations/`: the scripts used to pick the limits from past weather. The website doesn’t use them, and their downloaded data isn’t included.

## Run it

`npm run dev`, then open http://localhost:8787. Needs Node 24 or newer and no installs.
The switch at the bottom of the page shows the real call, a ride day, a no-ride day, the undecided look before 8 a.m. or the “Uh-oh” look when it’s past 8 and there’s no forecast. All but the real call use made-up weather. The local server adds it from `preview.js`, so it never goes online. If you first start the server after 8 a.m., the real call is “Uh-oh” for the rest of the day.
`npm test` checks the lock.

## Put it online (Cloudflare)

1. `npx wrangler login`
2. `npx wrangler d1 create high-low-ride`, then paste the ID it prints into `wrangler.jsonc`
3. `npx wrangler d1 execute high-low-ride --remote --file schema.sql`
4. `npx wrangler deploy`, which also connects highlow.bike (set in `wrangler.jsonc`; use your own domain if you copy this)
