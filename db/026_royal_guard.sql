-- Royal Guard: categories and severity on flags, learning from admin decisions, daily screening counts, admin settings.
ALTER TABLE flags ADD COLUMN category text;
ALTER TABLE flags ADD COLUMN severity smallint NOT NULL DEFAULT 1 CHECK (severity BETWEEN 1 AND 3);
ALTER TABLE flags ADD COLUMN score real NOT NULL DEFAULT 0;
ALTER TABLE flags ADD COLUMN note text;
CREATE INDEX flags_severity_idx ON flags (severity, created_at DESC);

CREATE TABLE guard_term_stats (
  term text PRIMARY KEY,
  confirmed int NOT NULL DEFAULT 0,
  dismissed int NOT NULL DEFAULT 0
);
CREATE TABLE guard_daily (
  day date PRIMARY KEY,
  scanned int NOT NULL DEFAULT 0,
  flagged int NOT NULL DEFAULT 0
);
CREATE TABLE platform_settings (
  key text PRIMARY KEY,
  value jsonb NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO platform_settings (key, value) VALUES ('guard', '{"autoSuspend": false, "threshold": 3}'::jsonb);
GRANT ALL ON guard_term_stats, guard_daily, platform_settings TO royalchat_app;
