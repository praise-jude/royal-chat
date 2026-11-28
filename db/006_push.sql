-- Push notification registrations (Expo for the mobile app, Web Push for browsers).
CREATE TABLE push_tokens (
  id bigserial PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('expo','web')),
  token text NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX push_tokens_user_idx ON push_tokens (user_id);
GRANT ALL ON push_tokens TO royalchat_app;
GRANT USAGE, SELECT ON SEQUENCE push_tokens_id_seq TO royalchat_app;
