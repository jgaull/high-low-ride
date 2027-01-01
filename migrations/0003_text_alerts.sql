-- Ride days we've asked Zapier to text the group about. The primary key keeps it to one text a day.
CREATE TABLE IF NOT EXISTS text_alerts (
  date TEXT PRIMARY KEY,
  sent_at TEXT NOT NULL
);
