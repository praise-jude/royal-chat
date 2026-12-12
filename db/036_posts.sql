-- Member posts (the feed): posts and reposts, reactions, comments. Additive only.
CREATE TABLE posts (
  id bigserial PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  body text NOT NULL DEFAULT '' CHECK (char_length(body) <= 2000),
  photo_mime text,
  is_repost boolean NOT NULL DEFAULT false,
  repost_of bigint REFERENCES posts(id) ON DELETE SET NULL, -- NULL on a repost whose original was deleted
  hidden boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX posts_user_idx ON posts (user_id, id DESC);
CREATE INDEX posts_repost_idx ON posts (repost_of);
-- One plain repost (no words added) of a post per member.
CREATE UNIQUE INDEX posts_plain_repost_idx ON posts (user_id, repost_of) WHERE is_repost AND body = '';

CREATE TABLE post_reactions (
  post_id bigint NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('like', 'love', 'celebrate', 'support', 'insightful', 'respect')),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (post_id, user_id)
);

CREATE TABLE post_comments (
  id bigserial PRIMARY KEY,
  post_id bigint NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  body text NOT NULL CHECK (char_length(body) BETWEEN 1 AND 1000),
  hidden boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX post_comments_post_idx ON post_comments (post_id, id);

ALTER TABLE flags DROP CONSTRAINT IF EXISTS flags_source_check;
ALTER TABLE flags ADD CONSTRAINT flags_source_check CHECK (source IN ('message', 'status', 'live', 'profile', 'community', 'business', 'post', 'comment'));

GRANT ALL ON posts, post_reactions, post_comments TO royalchat_app;
GRANT USAGE, SELECT ON SEQUENCE posts_id_seq, post_comments_id_seq TO royalchat_app;
