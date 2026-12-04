-- One row per live broadcast, kept after it ends so the admin dashboard can show daily and monthly totals.
-- (Reports about broadcasts reuse the existing "reports" table, so no separate report table is needed.)
CREATE TABLE live_sessions (
  id uuid PRIMARY KEY,
  host_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title text NOT NULL CHECK (char_length(title) <= 80),
  description text CHECK (char_length(description) <= 300),
  visibility text NOT NULL DEFAULT 'public' CHECK (visibility IN ('public', 'followers', 'private')),
  started_at timestamptz NOT NULL DEFAULT now(),
  ended_at timestamptz,
  peak_viewers integer NOT NULL DEFAULT 0,
  total_viewers integer NOT NULL DEFAULT 0,
  ended_by text CHECK (ended_by IN ('host', 'admin', 'timeout'))
);
CREATE INDEX live_sessions_started_idx ON live_sessions (started_at DESC);
CREATE INDEX live_sessions_host_idx ON live_sessions (host_id, started_at DESC);
GRANT SELECT, INSERT, UPDATE ON live_sessions TO royalchat_app;
