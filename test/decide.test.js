import test from 'node:test';
import assert from 'node:assert/strict';
import { localDb } from '../local-db.mjs';
import { addDays, addWind, extend, localTime, nightsFrom, problems, status, tick } from '../src/decide.js';

// September is UTC-7: 15:00Z is 8 a.m. in San Francisco.
const at = (t) => new Date(`2026-09-04T${t}:00Z`);
const says = (low, rain = 0, wind = 5) => async () => ({ '2026-09-04': { low, rain, wind }, '2026-09-05': { low: 40, rain: 0, wind: 0 } });
const down = async () => { throw new Error('down'); };

test('nothing is decided before 8 a.m.', async () => {
  const db = localDb();
  await tick(db, at('14:50'), says(65));
  assert.equal((await status(db, at('14:50'))).state, 'pending');
});
test('a ride that is on stays on when the forecast drops', async () => {
  const db = localDb();
  await tick(db, at('14:50'), says(61));
  await tick(db, at('18:00'), says(52));
  const s = await status(db, at('18:00'));
  assert.deepEqual([s.state, s.tonight.low], ['on', 61]);
});
test('a ride that is off stays off when the forecast warms up', async () => {
  const db = localDb();
  await tick(db, at('14:50'), says(55));
  await tick(db, at('18:00'), says(66));
  assert.equal((await status(db, at('18:00'))).state, 'off');
});
test('58 is warm enough, 57 is not', async () => {
  for (const [low, state, why] of [[58, 'on', []], [57, 'off', ['low']]]) {
    const db = localDb();
    await tick(db, at('14:50'), says(low));
    const s = await status(db, at('15:00'));
    assert.deepEqual([s.state, s.tonight.problems], [state, why]);
  }
});
test('the same limits hold in February', async () => {
  const now = new Date('2027-02-10T16:00:00Z'); // 8 a.m. in winter
  for (const [low, state] of [[58, 'on'], [57, 'off']]) {
    const db = localDb();
    await tick(db, new Date('2027-02-10T15:50:00Z'), async () => ({ '2027-02-10': { low, rain: 0, wind: 5 } }));
    const s = await status(db, now);
    assert.deepEqual([s.state, s.minLow, s.maxWind], [state, 58, 8]);
  }
});
test('an outage at 8 uses the last forecast if it is under 24 hours old', async () => {
  for (const [fetched, state] of [['2026-09-04T14:00:00Z', 'on'], ['2026-09-03T15:10:00Z', 'on'], ['2026-09-03T15:00:00Z', 'error']]) {
    const db = localDb();
    await tick(db, new Date(fetched), says(65));
    await tick(db, at('15:00'), down);
    assert.equal((await status(db, at('15:00'))).state, state, fetched);
  }
});
test('a forecast that comes in after 8 is too late to make the call', async () => {
  const db = localDb();
  await tick(db, at('14:50'), down);
  assert.equal((await status(db, at('14:50'))).state, 'pending');
  for (const time of ['15:00', '15:10', '20:00']) {
    await tick(db, at(time), says(65));
    const s = await status(db, at(time));
    assert.deepEqual([s.state, s.decidedAt], ['error', null], time);
  }
  // It still counts toward the next day's call.
  await tick(db, new Date('2026-09-05T15:00:00Z'), down);
  assert.equal((await status(db, new Date('2026-09-05T15:00:00Z'))).state, 'off');
});
test('a visitor right at 8 gets the call, and the next tick does not change it', async () => {
  const db = localDb();
  await tick(db, at('14:50'), says(65));
  assert.equal((await status(db, at('15:00'))).state, 'on');
  await tick(db, at('15:01'), says(50));
  assert.equal((await status(db, at('15:01'))).state, 'on');
});
test('a partial forecast does not replace a complete one, or make it look newer', async () => {
  const db = localDb();
  await tick(db, new Date('2026-09-03T16:00:00Z'), says(65));
  await tick(db, at('14:50'), says(50, 0, null));
  const s = await status(db, at('15:00'));
  assert.deepEqual([s.state, s.tonight.low], ['on', 65]);
  const old = localDb();
  await tick(old, new Date('2026-09-03T14:55:00Z'), says(65));
  await tick(old, at('14:50'), says(50, 0, null));
  assert.equal((await status(old, at('15:00'))).state, 'error');
});
test('without a forecast the error stays up all day, and the next day starts over', async () => {
  const db = localDb();
  for (const now of ['15:00', '19:00', '23:00'].map(at).concat(new Date('2026-09-05T06:50:00Z'))) {
    await tick(db, now, down);
    const s = await status(db, now);
    assert.deepEqual([s.state, s.tonight, s.decidedAt], ['error', null, null]);
  }
  assert.equal((await status(db, new Date('2026-09-05T07:00:00Z'))).state, 'pending');
});
test('the next day starts fresh', async () => {
  const db = localDb();
  await tick(db, at('14:50'), says(65));
  assert.equal((await status(db, new Date('2026-09-05T08:00:00Z'))).state, 'pending');
});
test('8 a.m. is right in summer, winter and across year end', () => {
  assert.deepEqual(localTime(new Date('2026-07-01T15:00:00Z')), { date: '2026-07-01', hour: 8 });
  assert.deepEqual(localTime(new Date('2026-12-01T16:00:00Z')), { date: '2026-12-01', hour: 8 });
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
});
test('rain above 30% or wind above 8 mph calls it off; exactly 30 and 8 are fine', async () => {
  for (const [rain, wind, state, why] of [[30, 8, 'on', []], [31, 5, 'off', ['rain']], [0, 8.1, 'off', ['wind']], [80, 20, 'off', ['rain', 'wind']]]) {
    const db = localDb();
    await tick(db, at('14:50'), says(65, rain, wind));
    const s = await status(db, at('15:00'));
    assert.deepEqual([s.state, s.tonight.problems], [state, why]);
  }
});
test('a ride that is on stays on when rain moves into the forecast', async () => {
  const db = localDb();
  await tick(db, at('14:50'), says(65, 10));
  await tick(db, at('20:00'), says(65, 90));
  const s = await status(db, at('20:00'));
  assert.deepEqual([s.state, s.tonight.rain], ['on', 10]);
});
test('a missing rain or wind forecast is an error, not treated as dry', async () => {
  const db = localDb();
  await tick(db, at('14:50'), says(65, null));
  assert.equal((await status(db, at('15:00'))).state, 'error');
});
test('nights use the next day\'s low and the worst ride hour', () => {
  const day = (d, t, evening = {}) => Array.from({ length: 24 }, (_, h) => ({
    startTime: `${d}T${String(h).padStart(2, '0')}:00:00-07:00`, temperature: t + h, temperatureUnit: 'F',
    probabilityOfPrecipitation: { value: evening[h]?.[0] ?? 0 }, windSpeed: evening[h]?.[1] ?? '5 mph',
  }));
  const n = nightsFrom([...day('2026-09-04', 50, { 15: [99, '40 mph'], 21: [20, '10 to 15 mph'], 22: [35, '8 mph'] }), ...day('2026-09-05', 61).slice(0, 23), ...day('2026-09-06', 40).slice(0, 9)]);
  assert.deepEqual(n['2026-09-04'], { low: 61, rain: 35 });
  assert.equal(n['2026-09-05'].low, null); // the next day is only partly forecast
  assert.deepEqual(problems(n['2026-09-04']), ['rain']);
});
test('the raw grid fills in later nights but never tonight or tomorrow', () => {
  const missing = { low: null, rain: null };
  const grid = {
    minTemperature: { values: ['05', '06', '07'].map((d) => ({ validTime: `2026-09-${d}T02:00:00+00:00/PT14H`, value: 16 })) },
    probabilityOfPrecipitation: { values: [{ validTime: '2026-09-04T00:00:00+00:00/P3D', value: 40 }] },
  };
  const n = extend({ '2026-09-04': missing, '2026-09-05': missing, '2026-09-06': { ...missing, rain: 5 } }, grid);
  assert.deepEqual([n['2026-09-04'], n['2026-09-05']], [missing, missing]);
  assert.deepEqual(n['2026-09-06'], { low: 61, rain: 5 });
});
test('wind is the worst ride hour, and unknown if any hour is missing', () => {
  const time = ['2026-09-04', '2026-09-05'].flatMap((d) => [19, 20, 21, 22, 23].map((h) => `${d}T${h}:00`));
  const n = addWind({ '2026-09-04': { low: 60, rain: 0 }, '2026-09-05': { low: 60, rain: 0 }, '2026-09-06': { low: 60, rain: 0 } }, { time, wind_speed_10m: [30, 5, 7.4, 6, 30, 1, 5, null, 5, 1] });
  assert.deepEqual(Object.values(n).map((x) => x.wind), [7.4, null, null]);
});

const history = async (db) => (await db.prepare('SELECT * FROM forecast_history ORDER BY date, night').all()).results.map((r) => ({ ...r }));

test('the 8 a.m. forecast is kept for every night ahead, and later ones do not change it', async () => {
  const db = localDb();
  const nights = (low) => async () => ({ '2026-09-03': { low: 70, rain: 0, wind: 1 }, '2026-09-04': { low, rain: 5, wind: 6.5 }, '2026-09-09': { low: low - 1, rain: 10, wind: null }, '2026-09-10': { low: null, rain: null, wind: null } });
  await tick(db, at('14:40'), nights(70));
  await tick(db, at('14:50'), nights(61));
  assert.deepEqual(await history(db), []); // not 8 yet
  await status(db, at('15:00')); // a visitor making the call first changes nothing
  for (const time of ['15:01', '15:10', '20:00']) await tick(db, at(time), nights(50));
  const fetched_at = at('14:50').toISOString();
  assert.deepEqual(await history(db), [
    { date: '2026-09-04', night: '2026-09-04', low_f: 61, rain_pct: 5, wind_mph: 6.5, fetched_at },
    { date: '2026-09-04', night: '2026-09-09', low_f: 60, rain_pct: 10, wind_mph: null, fetched_at },
  ]);
  // The next morning adds its own rows and leaves these alone.
  await tick(db, new Date('2026-09-05T15:00:00Z'), down);
  assert.deepEqual((await history(db)).map((r) => [r.date, r.night, r.low_f]), [
    ['2026-09-04', '2026-09-04', 61], ['2026-09-04', '2026-09-09', 60], ['2026-09-05', '2026-09-09', 49],
  ]);
});
test('the other nights are kept even when tonight has no call', async () => {
  const db = localDb();
  await tick(db, at('14:50'), says(65, null));
  await tick(db, at('15:00'), down);
  assert.equal((await status(db, at('15:00'))).state, 'error');
  assert.deepEqual((await history(db)).map((r) => [r.night, r.rain_pct]), [['2026-09-04', null], ['2026-09-05', 0]]);
});
test('a forecast from after 8, or over 24 hours old, is not kept', async () => {
  const late = localDb();
  for (const time of ['15:00', '15:10']) await tick(late, at(time), says(65));
  assert.deepEqual(await history(late), []);
  const old = localDb();
  await tick(old, new Date('2026-09-03T14:50:00Z'), says(65));
  await tick(old, at('15:00'), down);
  assert.deepEqual(await history(old), []);
});
test('the call and the forecast still work if the history cannot be saved', async () => {
  const db = localDb();
  await db.prepare('DROP TABLE forecast_history').run();
  await tick(db, at('14:50'), says(65));
  await tick(db, at('15:00'), says(50));
  const s = await status(db, at('15:00'));
  assert.deepEqual([s.state, s.forecastAt], ['on', at('15:00').toISOString()]);
});
