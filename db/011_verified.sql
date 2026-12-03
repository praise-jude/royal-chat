-- Verified (VIP) tick. Only set by the server owner, never by users.
ALTER TABLE users ADD COLUMN verified boolean NOT NULL DEFAULT false;
