-- Gifts (coins, wallet, gift history), profile photo gallery, profile song.
CREATE TABLE wallets (
  user_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  coins integer NOT NULL DEFAULT 100 CHECK (coins >= 0),
  last_daily date
);
CREATE TABLE gift_log (
  id bigserial PRIMARY KEY,
  from_user uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  to_user uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  gift text NOT NULL,
  qty integer NOT NULL DEFAULT 1 CHECK (qty BETWEEN 1 AND 99),
  coins integer NOT NULL,
  context text NOT NULL DEFAULT 'profile',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX gift_log_to_idx ON gift_log (to_user);
CREATE TABLE profile_photos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  mime text NOT NULL,
  size integer NOT NULL,
  caption text CHECK (char_length(caption) <= 120),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX profile_photos_user_idx ON profile_photos (user_id, created_at DESC);
CREATE TABLE profile_music (
  user_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  title text NOT NULL CHECK (char_length(title) <= 80),
  mime text NOT NULL,
  size integer NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON wallets, gift_log, profile_photos, profile_music TO royalchat_app;
GRANT USAGE, SELECT ON SEQUENCE gift_log_id_seq TO royalchat_app;

-- Friend requests. A row is a request from from_user to to_user; "accepted" makes them friends (in either direction).
CREATE TABLE friend_requests (
  from_user uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  to_user uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted')),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (from_user, to_user),
  CHECK (from_user <> to_user)
);
CREATE INDEX friend_requests_to_idx ON friend_requests (to_user);
GRANT ALL ON friend_requests TO royalchat_app;
