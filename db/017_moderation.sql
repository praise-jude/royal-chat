-- Automatic abuse detection: flagged content for admins to review, plus an admin-managed word list.
CREATE TABLE flags (
  id bigserial PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  source text NOT NULL CHECK (source IN ('message', 'status', 'live', 'profile', 'community', 'business')),
  conversation_id uuid,
  ref text,
  excerpt text NOT NULL,
  terms text[] NOT NULL,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'reviewed', 'dismissed')),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX flags_status_idx ON flags (status, created_at DESC);
CREATE INDEX flags_user_idx ON flags (user_id, created_at DESC);
CREATE UNIQUE INDEX flags_dedupe_idx ON flags (user_id, source, ref) WHERE ref IS NOT NULL;
CREATE TABLE banned_words (
  word text PRIMARY KEY CHECK (word ~ '^[a-z0-9 ]{2,30}$'),
  added_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON flags, banned_words TO royalchat_app;
GRANT USAGE, SELECT ON SEQUENCE flags_id_seq TO royalchat_app;
