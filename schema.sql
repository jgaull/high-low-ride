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
-- People who want an email when the ride is on. Unsubscribing deletes the row.
CREATE TABLE IF NOT EXISTS subscribers (
  email TEXT PRIMARY KEY,
  token TEXT NOT NULL UNIQUE, -- the secret in their confirm and unsubscribe links
  asked_at TEXT NOT NULL, -- when we last sent a confirmation email
  confirmed_at TEXT, -- empty until they confirm; unconfirmed rows are deleted after a week
  emailed_for TEXT -- date of the last ride we emailed them about
);
-- Who said they're going tonight. The primary key keeps it to one per person. Rows are deleted the next day.
CREATE TABLE IF NOT EXISTS rsvps (
  date TEXT NOT NULL,
  rider TEXT NOT NULL, -- a random ID from their browser, or a scrambled one from their email link
  PRIMARY KEY (date, rider)
);
