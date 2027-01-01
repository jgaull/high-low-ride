-- Email addresses move to Resend's list. The code moves the people in subscribers over and empties it;
-- a later migration can then remove it.

-- Who was sent a confirmation email in the last day, so nobody gets flooded with them. Scrambled with a secret key, never an address.
CREATE TABLE IF NOT EXISTS confirmations (
  who TEXT PRIMARY KEY,
  asked_at TEXT NOT NULL
);
-- The email for each ride day. Resend holds one draft per day, and a draft can only go out once.
CREATE TABLE IF NOT EXISTS ride_emails (
  date TEXT PRIMARY KEY,
  broadcast TEXT NOT NULL, -- Resend's ID for it
  sent_at TEXT -- empty until we know it went out
);
-- Keeps the unsubscribe links working in emails sent before the move.
CREATE TABLE IF NOT EXISTS old_links (
  token TEXT PRIMARY KEY,
  who TEXT NOT NULL, -- scrambled like in confirmations, to find this row if they sign up again
  contact TEXT NOT NULL -- Resend's ID for the person, which changes when they sign up again
);
-- When Resend last refused to take someone, so they don't hold up everyone else.
ALTER TABLE subscribers ADD COLUMN refused_at TEXT;
-- When they unsubscribed. The row goes once we're sure Resend doesn't have them, in case they left in the middle of being moved.
ALTER TABLE subscribers ADD COLUMN left_at TEXT;
-- If the move happens on a ride day after the emails went out, don't send them again.
INSERT OR IGNORE INTO ride_emails (date, broadcast, sent_at)
  SELECT DISTINCT emailed_for, 'before the move', emailed_for FROM subscribers WHERE emailed_for IS NOT NULL;
