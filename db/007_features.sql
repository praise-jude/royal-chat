-- Edit messages, forward, disappearing messages, pin/mute/archive chats, starred messages, profile photo + about.
ALTER TABLE messages ADD COLUMN edited_at timestamptz;
ALTER TABLE messages ADD COLUMN forwarded boolean NOT NULL DEFAULT false;
ALTER TABLE messages ADD COLUMN expires_at timestamptz;
CREATE INDEX messages_expires_idx ON messages (expires_at) WHERE expires_at IS NOT NULL;

ALTER TABLE conversations ADD COLUMN disappear_secs integer CHECK (disappear_secs IS NULL OR disappear_secs BETWEEN 60 AND 31536000);

ALTER TABLE conversation_members ADD COLUMN pinned_at timestamptz;
ALTER TABLE conversation_members ADD COLUMN muted boolean NOT NULL DEFAULT false;
ALTER TABLE conversation_members ADD COLUMN archived boolean NOT NULL DEFAULT false;

CREATE TABLE message_stars (
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  message_id bigint NOT NULL REFERENCES messages(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, message_id)
);

ALTER TABLE users ADD COLUMN about text CHECK (char_length(about) <= 140);
ALTER TABLE users ADD COLUMN avatar_v integer NOT NULL DEFAULT 0;

GRANT ALL ON message_stars TO royalchat_app;
