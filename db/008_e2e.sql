-- End-to-end encryption: public keys, per-chat keys wrapped for each member, ciphertext flag on messages.
ALTER TABLE users ADD COLUMN public_key text CHECK (char_length(public_key) = 44);
ALTER TABLE conversations ADD COLUMN encrypted boolean NOT NULL DEFAULT false;
ALTER TABLE conversations ADD COLUMN key_version integer NOT NULL DEFAULT 0;
ALTER TABLE messages ADD COLUMN enc boolean NOT NULL DEFAULT false;
ALTER TABLE messages ADD COLUMN key_version integer;

CREATE TABLE conversation_keys (
  conversation_id uuid NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  version integer NOT NULL,
  wrapped text NOT NULL,
  nonce text NOT NULL,
  sender_pub text NOT NULL,
  PRIMARY KEY (conversation_id, user_id, version)
);
GRANT ALL ON conversation_keys TO royalchat_app;
