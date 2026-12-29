-- One row per day. The primary key is what makes the call final.
CREATE TABLE IF NOT EXISTS decisions (
  date TEXT PRIMARY KEY,
  ride INTEGER NOT NULL,
  low_f REAL,
  rain_pct REAL,
  wind_mph REAL,
  decided_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS forecast (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  nights TEXT NOT NULL,
  fetched_at TEXT NOT NULL
);
