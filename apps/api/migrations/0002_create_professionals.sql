-- Up Migration
CREATE TABLE professionals (
  id            uuid        PRIMARY KEY,
  email         text        NOT NULL,
  name          text        NOT NULL,
  password_hash text        NOT NULL,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT professionals_email_unique UNIQUE (email)
);

-- Down Migration
DROP TABLE IF EXISTS professionals;
