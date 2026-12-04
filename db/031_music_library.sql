-- Music library and Royal Radio (a shared live stream of library songs). Additive only.
CREATE TABLE music_tracks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  uploader_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 100),
  artist text NOT NULL DEFAULT '' CHECK (char_length(artist) <= 100),
  mime text NOT NULL,
  size int NOT NULL,
  duration_ms int NOT NULL CHECK (duration_ms BETWEEN 5000 AND 1500000),
  plays int NOT NULL DEFAULT 0,
  hidden boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX music_tracks_created_idx ON music_tracks (created_at DESC) WHERE NOT hidden;
CREATE INDEX music_tracks_uploader_idx ON music_tracks (uploader_id);
GRANT ALL ON music_tracks TO royalchat_app;
