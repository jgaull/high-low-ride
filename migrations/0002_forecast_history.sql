-- The forecast each day's call was based on, for every night it covered. Never deleted: matched with decisions,
-- it shows how often a forecast some days out turned into a ride.
CREATE TABLE IF NOT EXISTS forecast_history (
  date TEXT NOT NULL, -- the morning it was saved
  night TEXT NOT NULL, -- the ride night it's about
  low_f REAL,
  rain_pct REAL,
  wind_mph REAL,
  fetched_at TEXT NOT NULL,
  PRIMARY KEY (date, night)
);
