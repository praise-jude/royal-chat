-- Statuses: background colours, photos, who viewed (with time), likes. Following people.
ALTER TABLE statuses DROP CONSTRAINT IF EXISTS statuses_body_check;
ALTER TABLE statuses ADD CONSTRAINT statuses_body_check CHECK (char_length(body) <= 280);
ALTER TABLE statuses ADD COLUMN bg text;
ALTER TABLE statuses ADD COLUMN photo_mime text;
ALTER TABLE status_views ADD COLUMN viewed_at timestamptz NOT NULL DEFAULT now();

CREATE TABLE status_likes (
  status_id bigint NOT NULL REFERENCES statuses(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (status_id, user_id)
);
CREATE TABLE follows (
  follower_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  followee_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (follower_id, followee_id),
  CHECK (follower_id <> followee_id)
);
CREATE INDEX follows_followee_idx ON follows (followee_id);
GRANT ALL ON status_likes, follows TO royalchat_app;
