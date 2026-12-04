-- Polls inside chats and a pinned message per conversation.
CREATE TABLE polls (
  message_id bigint PRIMARY KEY REFERENCES messages(id) ON DELETE CASCADE,
  question text NOT NULL CHECK (char_length(question) BETWEEN 1 AND 200),
  options jsonb NOT NULL,
  multi boolean NOT NULL DEFAULT false
);
CREATE TABLE poll_votes (
  message_id bigint NOT NULL REFERENCES polls(message_id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  option_idx int NOT NULL CHECK (option_idx BETWEEN 0 AND 9),
  PRIMARY KEY (message_id, user_id, option_idx)
);
ALTER TABLE conversations ADD COLUMN pinned_message_id bigint REFERENCES messages(id) ON DELETE SET NULL;
GRANT ALL ON polls, poll_votes TO royalchat_app;
