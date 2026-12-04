-- Royal AI usage log: for daily limits and cost monitoring. Stores sizes only, never the questions or answers.
CREATE TABLE ai_usage (
  id bigserial PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  at timestamptz NOT NULL DEFAULT now(),
  in_chars int NOT NULL DEFAULT 0,
  out_chars int NOT NULL DEFAULT 0,
  ok boolean NOT NULL DEFAULT true
);
CREATE INDEX ai_usage_user_day_idx ON ai_usage (user_id, at DESC);
GRANT ALL ON ai_usage TO royalchat_app;
GRANT USAGE, SELECT ON SEQUENCE ai_usage_id_seq TO royalchat_app;
