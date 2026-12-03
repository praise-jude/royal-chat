-- Royal Business: business profile, product catalogue, quick replies.
CREATE TABLE business_profiles (
  user_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (char_length(name) BETWEEN 2 AND 80),
  category text NOT NULL DEFAULT 'Other' CHECK (char_length(category) <= 40),
  description text NOT NULL DEFAULT '' CHECK (char_length(description) <= 500),
  address text NOT NULL DEFAULT '' CHECK (char_length(address) <= 160),
  hours text NOT NULL DEFAULT '' CHECK (char_length(hours) <= 120),
  website text NOT NULL DEFAULT '' CHECK (char_length(website) <= 200),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE catalog_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 80),
  description text NOT NULL DEFAULT '' CHECK (char_length(description) <= 400),
  price_minor bigint CHECK (price_minor IS NULL OR price_minor BETWEEN 0 AND 100000000000),
  currency text NOT NULL DEFAULT 'NGN' CHECK (currency IN ('NGN','USD','GBP','EUR','GHS','KES','ZAR')),
  photo_mime text,
  available boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX catalog_items_user_idx ON catalog_items (user_id, created_at DESC);
CREATE TABLE quick_replies (
  id bigserial PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  shortcut text NOT NULL CHECK (shortcut ~ '^[a-z0-9_]{1,20}$'),
  text text NOT NULL CHECK (char_length(text) BETWEEN 1 AND 1000),
  UNIQUE (user_id, shortcut)
);
GRANT ALL ON business_profiles, catalog_items, quick_replies TO royalchat_app;
GRANT USAGE, SELECT ON SEQUENCE quick_replies_id_seq TO royalchat_app;
