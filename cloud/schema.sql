-- Public beta only. Never import Personal data.
CREATE TABLE IF NOT EXISTS flows (
  id TEXT PRIMARY KEY, expires INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS flow_expiry ON flows(expires);
CREATE TABLE IF NOT EXISTS accounts (
  subject TEXT PRIMARY KEY, code TEXT UNIQUE NOT NULL,
  created INTEGER NOT NULL, disabled INTEGER NOT NULL DEFAULT 0 CHECK(disabled IN (0,1))
);
CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY, subject TEXT NOT NULL REFERENCES accounts(subject) ON DELETE CASCADE, expires INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS session_expiry ON sessions(expires);
CREATE INDEX IF NOT EXISTS by_subject ON sessions(subject);
CREATE TABLE IF NOT EXISTS budgets (
  day INTEGER NOT NULL, subject TEXT NOT NULL, used INTEGER NOT NULL,
  PRIMARY KEY(day,subject)
);

-- Anonymous totals keep the shared cap independent of account deletion.
CREATE TABLE IF NOT EXISTS retired_usage(day INTEGER PRIMARY KEY, used INTEGER NOT NULL);

CREATE TABLE IF NOT EXISTS records (
  account TEXT NOT NULL REFERENCES accounts(code) ON DELETE CASCADE,
  slot TEXT NOT NULL, revision INTEGER NOT NULL, data BLOB NOT NULL,
  PRIMARY KEY(account,slot)
);

-- Unverified visitor tickets are independent of accounts and never restored from app snapshots.
CREATE TABLE IF NOT EXISTS visitor_help (
  id TEXT PRIMARY KEY, expires INTEGER NOT NULL, data BLOB NOT NULL,
  answered INTEGER NOT NULL DEFAULT 0 CHECK(answered IN (0,1))
);
CREATE INDEX IF NOT EXISTS visitor_expiry ON visitor_help(expires);
