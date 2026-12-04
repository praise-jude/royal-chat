-- View-once photos, chat lock (PIN), broadcast lists.
ALTER TABLE messages ADD COLUMN view_once boolean NOT NULL DEFAULT false;
ALTER TABLE messages ADD COLUMN view_once_opened_at timestamptz;
ALTER TABLE users ADD COLUMN chat_pin_hash text;
ALTER TABLE conversation_members ADD COLUMN locked boolean NOT NULL DEFAULT false;
ALTER TABLE sessions ADD COLUMN lock_until timestamptz;

CREATE TABLE broadcast_lists (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 40),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX broadcast_owner_idx ON broadcast_lists (owner_id);
CREATE TABLE broadcast_members (
  list_id uuid NOT NULL REFERENCES broadcast_lists(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  PRIMARY KEY (list_id, user_id)
);
GRANT ALL ON broadcast_lists, broadcast_members TO royalchat_app;
