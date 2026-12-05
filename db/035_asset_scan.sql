-- New uploads wait here until the virus scanner has looked at them; only clean files are switched on.
ALTER TABLE live_assets ADD COLUMN scan text NOT NULL DEFAULT 'clean' CHECK (scan IN ('pending', 'clean', 'error'));

-- Emoji image stickers: small pictures that belong to a reaction pack.
ALTER TABLE live_assets DROP CONSTRAINT live_assets_kind_check;
ALTER TABLE live_assets ADD CONSTRAINT live_assets_kind_check CHECK (kind IN ('background', 'sound', 'sticker'));
ALTER TABLE live_assets ADD COLUMN pack_id uuid REFERENCES live_packs(id) ON DELETE CASCADE;
CREATE INDEX live_assets_pack_idx ON live_assets (pack_id) WHERE pack_id IS NOT NULL;
