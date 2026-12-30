-- No account or request identifiers. UTC epoch seconds.
CREATE TABLE IF NOT EXISTS service_metrics (
  bucket INTEGER NOT NULL, service TEXT NOT NULL,
  requests INTEGER NOT NULL, errors INTEGER NOT NULL, limited INTEGER NOT NULL,
  duration INTEGER NOT NULL, slow INTEGER NOT NULL, local_ms INTEGER NOT NULL,
  PRIMARY KEY(bucket,service)
);
CREATE TABLE IF NOT EXISTS service_health (
  name TEXT PRIMARY KEY, checked INTEGER NOT NULL, status TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS service_events (
  id INTEGER PRIMARY KEY, time INTEGER NOT NULL, kind TEXT NOT NULL,
  active INTEGER NOT NULL, email TEXT NOT NULL, teams TEXT NOT NULL,
  UNIQUE(kind,time)
);
CREATE INDEX IF NOT EXISTS event_time ON service_events(time);

-- Optional private Drive pickup. Payload is already an encrypted .mmc.
CREATE TABLE IF NOT EXISTS archive_stage (
  version TEXT NOT NULL, part INTEGER NOT NULL, payload TEXT NOT NULL,
  PRIMARY KEY(version,part)
);

-- Short-lived, allowlisted event metadata. Never log a request body, URL or identity.
CREATE TABLE IF NOT EXISTS service_log (
  id INTEGER PRIMARY KEY, time INTEGER NOT NULL, service TEXT NOT NULL,
  outcome TEXT NOT NULL, ms INTEGER NOT NULL, diagnostic TEXT
);
CREATE INDEX IF NOT EXISTS service_log_time ON service_log(time);
