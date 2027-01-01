-- How many people RSVP'd to each past ride, saved when that night's RSVPs are deleted. Never deleted, and only a
-- total: it can't say who went. A ride nobody RSVP'd to has no row, and neither do rides from before this table.
CREATE TABLE IF NOT EXISTS ride_counts (
  date TEXT PRIMARY KEY,
  going INTEGER NOT NULL
);
