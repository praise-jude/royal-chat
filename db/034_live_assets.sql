-- Extra things admins add for lives: background pictures, sound effects, and reaction (emoji) packs. Uploaded files live on disk
-- (UPLOAD_DIR/live-assets/<id>); only the details are stored here. "slug" names the built-in sound effects so every app can find them.
CREATE TABLE live_assets (
  id uuid PRIMARY KEY,
  kind text NOT NULL CHECK (kind IN ('background', 'sound')),
  name text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 60),
  slug text UNIQUE CHECK (slug IS NULL OR slug ~ '^[a-z0-9-]{2,24}$'),
  category text CHECK (category IN ('welcome', 'celebrate', 'gift', 'interact')),
  mime text NOT NULL,
  size integer NOT NULL CHECK (size > 0),
  active boolean NOT NULL DEFAULT true,
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX live_assets_kind_idx ON live_assets (kind, active);
CREATE TABLE live_packs (
  id uuid PRIMARY KEY,
  name text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 40),
  emojis text NOT NULL CHECK (char_length(emojis) BETWEEN 1 AND 200),
  active boolean NOT NULL DEFAULT true,
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON live_assets, live_packs TO royalchat_app;
