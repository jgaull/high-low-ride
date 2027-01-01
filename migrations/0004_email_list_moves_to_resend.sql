-- Resend keeps the email list now, so delete the addresses we had. The only one was the owner's, who will sign up again.
-- The empty table can be dropped in a later deploy, once no running code uses it.
DELETE FROM subscribers;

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
