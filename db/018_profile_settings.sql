-- Profile info (birthday, gender), language, settings, Premium, auto-reply, invites, scheduled messages, linked accounts.
ALTER TABLE users ADD COLUMN birthday date CHECK (birthday IS NULL OR (birthday >= DATE '1900-01-01' AND birthday <= current_date));
ALTER TABLE users ADD COLUMN gender text CHECK (gender IN ('male', 'female'));
ALTER TABLE users ADD COLUMN show_birthday boolean NOT NULL DEFAULT true;
ALTER TABLE users ADD COLUMN language text NOT NULL DEFAULT 'en' CHECK (language IN ('en', 'fr', 'es', 'pt', 'ha', 'yo', 'ig', 'pcm'));
ALTER TABLE users ADD COLUMN premium_until timestamptz;
ALTER TABLE users ADD COLUMN settings jsonb NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE users ADD COLUMN auto_reply jsonb NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE users ADD COLUMN invited_by uuid REFERENCES users(id) ON DELETE SET NULL;
ALTER TABLE messages ADD COLUMN auto boolean NOT NULL DEFAULT false;

CREATE TABLE scheduled_messages (
  id bigserial PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  conversation_id uuid NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  body text NOT NULL CHECK (char_length(body) BETWEEN 1 AND 4000),
  reply_to bigint,
  send_at timestamptz NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'sent', 'failed', 'cancelled')),
  error text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX scheduled_due_idx ON scheduled_messages (send_at) WHERE status = 'pending';
CREATE INDEX scheduled_user_idx ON scheduled_messages (user_id, created_at DESC);

CREATE TABLE account_links (
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  linked_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, linked_id),
  CHECK (user_id <> linked_id)
);
GRANT ALL ON scheduled_messages, account_links TO royalchat_app;
GRANT USAGE, SELECT ON SEQUENCE scheduled_messages_id_seq TO royalchat_app;
