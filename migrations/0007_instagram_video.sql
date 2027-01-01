-- Where the album's animated first page stands: 'asked' once GitHub has been told to make it, 'used' once Instagram has
-- it, 'failed' if Instagram turned it down. Empty means the album has the picture instead.
ALTER TABLE instagram_posts ADD COLUMN video TEXT;
