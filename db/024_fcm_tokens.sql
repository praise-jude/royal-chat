-- Allow Firebase Cloud Messaging device tokens (kind 'fcm') next to Expo and Web Push tokens.
ALTER TABLE push_tokens DROP CONSTRAINT push_tokens_kind_check;
ALTER TABLE push_tokens ADD CONSTRAINT push_tokens_kind_check CHECK (kind IN ('expo', 'web', 'fcm'));
