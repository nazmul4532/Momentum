-- Public beta only. Never import Personal data.
CREATE TABLE IF NOT EXISTS flows (
  id TEXT PRIMARY KEY, expires INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS flow_expiry ON flows(expires);
CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY, subject TEXT NOT NULL, expires INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS session_expiry ON sessions(expires);
CREATE INDEX IF NOT EXISTS by_subject ON sessions(subject);
CREATE TABLE IF NOT EXISTS budgets (
  day INTEGER NOT NULL, subject TEXT NOT NULL, used INTEGER NOT NULL,
  PRIMARY KEY(day,subject)
);
