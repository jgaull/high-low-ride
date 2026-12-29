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
  await tick(db, at('15:00'), says(61));
  await tick(db, at('18:00'), says(52));
  const s = await status(db, at('18:00'));
  assert.deepEqual([s.state, s.tonight.low], ['on', 61]);
});
test('a ride that is off stays off when the forecast warms up', async () => {
  const db = localDb();
  await tick(db, at('15:00'), says(55));
  await tick(db, at('18:00'), says(66));
  assert.equal((await status(db, at('18:00'))).state, 'off');
});
test('58 is warm enough, 57 is not', async () => {
  for (const [low, state, why] of [[58, 'on', []], [57, 'off', ['low']]]) {
    const db = localDb();
    await tick(db, at('15:00'), says(low));
    const s = await status(db, at('15:00'));
    assert.deepEqual([s.state, s.tonight.problems], [state, why]);
  }
});
test('the same limits hold in February', async () => {
  const now = new Date('2027-02-10T16:00:00Z'); // 8 a.m. in winter
  for (const [low, state] of [[58, 'on'], [57, 'off']]) {
    const db = localDb();
    await tick(db, now, async () => ({ '2027-02-10': { low, rain: 0, wind: 5 } }));
    const s = await status(db, now);
    assert.deepEqual([s.state, s.minLow, s.maxWind], [state, 58, 8]);
  }
});
test('an outage at 8 is retried and never uses an old forecast', async () => {
  const db = localDb();
  await tick(db, at('14:50'), says(65));
  await tick(db, at('15:00'), down);
  const s = await status(db, at('15:00'));
  assert.deepEqual([s.state, s.late], ['pending', true]);
  await tick(db, at('15:10'), says(63));
  assert.equal((await status(db, at('15:10'))).state, 'on');
});
test('no forecast by noon means no ride', async () => {
  const db = localDb();
  await tick(db, at('19:00'), down);
  const s = await status(db, at('19:00'));
  assert.deepEqual([s.state, s.tonight], ['off', null]);
});
test('the next day starts fresh', async () => {
  const db = localDb();
  await tick(db, at('15:00'), says(65));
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
    await tick(db, at('15:00'), says(65, rain, wind));
    const s = await status(db, at('15:00'));
    assert.deepEqual([s.state, s.tonight.problems], [state, why]);
  }
});
test('a ride that is on stays on when rain moves into the forecast', async () => {
  const db = localDb();
  await tick(db, at('15:00'), says(65, 10));
  await tick(db, at('20:00'), says(65, 90));
  const s = await status(db, at('20:00'));
  assert.deepEqual([s.state, s.tonight.rain], ['on', 10]);
});
test('a missing rain or wind forecast is retried, not treated as dry', async () => {
  const db = localDb();
  await tick(db, at('15:00'), says(65, null));
  assert.equal((await status(db, at('15:00'))).state, 'pending');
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
