-- One Instagram album per ride day. Containers are Instagram's drafts, one per page and one for the whole album. The
-- album's status says whether it went out.
CREATE TABLE IF NOT EXISTS instagram_posts (
  date TEXT PRIMARY KEY,
  pages TEXT, -- the pages' container IDs, comma-separated. Empty until Instagram accepts them all, and again if it rejects any
  container TEXT, -- the album's, likewise
  picture TEXT, -- the JPEG in base64, until the post is up. If it never goes up, until the next ride day
  posted_at TEXT
);
