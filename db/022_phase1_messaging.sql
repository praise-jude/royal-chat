-- Phase 1 messaging: delivered state, chat folders, message reminders, synced drafts. Additive only.
ALTER TABLE messages ADD COLUMN delivered_at timestamptz;
CREATE INDEX messages_undelivered_idx ON messages (conversation_id) WHERE delivered_at IS NULL;
ALTER TABLE conversation_members ADD COLUMN draft text CHECK (draft IS NULL OR char_length(draft) <= 4000);

CREATE TABLE chat_folders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 24),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX chat_folders_user_idx ON chat_folders (user_id);
CREATE TABLE chat_folder_items (
  folder_id uuid NOT NULL REFERENCES chat_folders(id) ON DELETE CASCADE,
  conversation_id uuid NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  PRIMARY KEY (folder_id, conversation_id)
);

CREATE TABLE message_reminders (
  id bigserial PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  conversation_id uuid NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  message_id bigint NOT NULL REFERENCES messages(id) ON DELETE CASCADE,
  remind_at timestamptz NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'sent', 'cancelled')),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX reminders_due_idx ON message_reminders (remind_at) WHERE status = 'pending';
CREATE INDEX reminders_user_idx ON message_reminders (user_id, created_at DESC);
GRANT ALL ON chat_folders, chat_folder_items, message_reminders TO royalchat_app;
GRANT USAGE, SELECT ON SEQUENCE message_reminders_id_seq TO royalchat_app;
