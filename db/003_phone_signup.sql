-- Phone-number sign-up: accounts can exist without a password, identified by a verified phone number.
ALTER TABLE users ADD COLUMN phone text UNIQUE CHECK (phone ~ '^\+[1-9][0-9]{7,14}$');
ALTER TABLE users ALTER COLUMN password_hash DROP NOT NULL;
ALTER TABLE users ADD CONSTRAINT users_has_credential CHECK (password_hash IS NOT NULL OR phone IS NOT NULL);

-- One active code per phone number. Codes are stored hashed (HMAC), never in clear text.
CREATE TABLE phone_codes (
  phone text PRIMARY KEY,
  code_hash text NOT NULL,
  expires_at timestamptz NOT NULL,
  attempts int NOT NULL DEFAULT 0,
  sent_count int NOT NULL DEFAULT 1,
  window_start timestamptz NOT NULL DEFAULT now(),
  last_sent timestamptz NOT NULL DEFAULT now()
);
