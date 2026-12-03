-- Sign up and log in with an email address as well as a username.
ALTER TABLE users ADD COLUMN email text UNIQUE CHECK (char_length(email) <= 254 AND email ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$');
