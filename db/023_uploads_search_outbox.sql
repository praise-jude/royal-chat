-- Resumable large uploads, de-duplication of retried messages (offline outbox). Additive only.
ALTER TABLE messages ADD COLUMN client_id text CHECK (client_id IS NULL OR char_length(client_id) <= 64);
CREATE UNIQUE INDEX messages_client_id_idx ON messages (sender_id, client_id) WHERE client_id IS NOT NULL;

CREATE TABLE upload_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  conversation_id uuid NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  name text NOT NULL,
  mime text NOT NULL,
  size bigint NOT NULL CHECK (size > 0),
  received bigint NOT NULL DEFAULT 0,
  duration_ms int,
  attachment_id uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX upload_sessions_user_idx ON upload_sessions (user_id, created_at DESC);
GRANT ALL ON upload_sessions TO royalchat_app;
