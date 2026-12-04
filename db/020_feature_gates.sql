-- Admin-controlled feature unlocks: a feature opens automatically once a member has enough followers.
CREATE TABLE feature_gates (
  key text PRIMARY KEY,
  min_followers int NOT NULL DEFAULT 0 CHECK (min_followers BETWEEN 0 AND 10000000),
  enabled boolean NOT NULL DEFAULT true,
  updated_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO feature_gates (key) VALUES ('live'), ('business'), ('gallery'), ('music'), ('polls'), ('voice_notes'), ('photo_status');
GRANT ALL ON feature_gates TO royalchat_app;
