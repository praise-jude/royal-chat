-- Email verification codes for sign-up, sign-in and password reset. Additive only.
CREATE TABLE email_codes (
  email text NOT NULL,
  purpose text NOT NULL CHECK (purpose IN ('signup', 'login', 'reset')),
  code_hash text NOT NULL,
  expires_at timestamptz NOT NULL,
  attempts int NOT NULL DEFAULT 0,
  sent_count int NOT NULL DEFAULT 1,
  window_start timestamptz NOT NULL DEFAULT now(),
  last_sent timestamptz NOT NULL DEFAULT now(),
  payload jsonb,
  PRIMARY KEY (email, purpose)
);
ALTER TABLE users ADD COLUMN email_verified boolean NOT NULL DEFAULT false;
GRANT ALL ON email_codes TO royalchat_app;
