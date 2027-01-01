-- Ride days we've posted to Discord about. The primary key keeps it to one post a day.
CREATE TABLE IF NOT EXISTS discord_posts (
  date TEXT PRIMARY KEY,
  posted_at TEXT NOT NULL
);
