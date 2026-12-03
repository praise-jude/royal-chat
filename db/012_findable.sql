-- Whether people can find me by my exact phone number or email address (on by default).
ALTER TABLE users ADD COLUMN findable boolean NOT NULL DEFAULT true;
