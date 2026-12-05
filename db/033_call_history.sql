-- One row per finished one-to-one call, so the Calls page can show each person's real call history.
CREATE TABLE video_calls (
  id uuid PRIMARY KEY,
  caller_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  callee_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  conversation_id uuid REFERENCES conversations(id) ON DELETE SET NULL,
  video boolean NOT NULL DEFAULT false,
  started_at timestamptz NOT NULL DEFAULT now(),
  duration_secs integer NOT NULL DEFAULT 0,
  outcome text NOT NULL CHECK (outcome IN ('answered', 'missed', 'declined'))
);
CREATE INDEX video_calls_caller_idx ON video_calls (caller_id, started_at DESC);
CREATE INDEX video_calls_callee_idx ON video_calls (callee_id, started_at DESC);
GRANT SELECT, INSERT ON video_calls TO royalchat_app;
