-- Privacy settings, blocked contacts, session device names.
ALTER TABLE users ADD COLUMN read_receipts boolean NOT NULL DEFAULT true;
ALTER TABLE users ADD COLUMN show_last_seen boolean NOT NULL DEFAULT true;
ALTER TABLE sessions ADD COLUMN user_agent text;
CREATE TABLE blocks (
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  blocked_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, blocked_id),
  CHECK (user_id <> blocked_id)
);
GRANT ALL ON blocks TO royalchat_app;
