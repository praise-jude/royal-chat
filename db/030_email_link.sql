-- Let a signed-in member attach and verify an email address on an existing account.
ALTER TABLE email_codes DROP CONSTRAINT email_codes_purpose_check;
ALTER TABLE email_codes ADD CONSTRAINT email_codes_purpose_check CHECK (purpose IN ('signup', 'login', 'reset', 'addemail'));
