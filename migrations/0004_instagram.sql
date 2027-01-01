-- One Instagram post per ride day. The container is Instagram's draft of the post; its status says whether it went out.
CREATE TABLE IF NOT EXISTS instagram_posts (
  date TEXT PRIMARY KEY,
  container TEXT, -- empty until Instagram accepts the draft, and again if it rejects it
  picture TEXT, -- the JPEG in base64, until the post is up
  posted_at TEXT
);
-- Instagram's tokens last 60 days, so the Worker keeps a refreshed copy here.
CREATE TABLE IF NOT EXISTS instagram_token (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  token TEXT NOT NULL,
  seed TEXT NOT NULL, -- a hash of the INSTAGRAM_TOKEN secret this copy came from
  refreshed_at TEXT NOT NULL
);
