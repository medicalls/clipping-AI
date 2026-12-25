CREATE TABLE users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL,
  seen_at INTEGER NOT NULL,
  comp_plan TEXT,               -- plan given by an admin, wins over a paid one
  profile TEXT NOT NULL DEFAULT '{}',
  referral_code TEXT NOT NULL UNIQUE,
  referred_by TEXT,
  source TEXT,
  tips INTEGER NOT NULL DEFAULT 1
);
CREATE INDEX users_created ON users(created_at);
CREATE INDEX users_referrer ON users(referred_by);

CREATE TABLE sessions (hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, expires_at INTEGER NOT NULL);
CREATE INDEX sessions_user ON sessions(user_id);
CREATE TABLE codes (email TEXT PRIMARY KEY, hash TEXT NOT NULL, tries INTEGER NOT NULL DEFAULT 0, expires_at INTEGER NOT NULL);

CREATE TABLE subscriptions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  provider TEXT NOT NULL,
  plan TEXT NOT NULL,
  interval TEXT NOT NULL,
  status TEXT NOT NULL,
  amount INTEGER NOT NULL,      -- cents per interval
  period_end INTEGER NOT NULL,
  canceling INTEGER NOT NULL DEFAULT 0,
  founding INTEGER NOT NULL DEFAULT 0,
  reminded_for INTEGER,         -- period_end a renewal reminder was sent for
  started_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX subscriptions_user ON subscriptions(user_id);

CREATE TABLE payments (id TEXT PRIMARY KEY, user_id TEXT, amount INTEGER NOT NULL, refunded INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL);
CREATE TABLE webhooks (id TEXT PRIMARY KEY, type TEXT NOT NULL, received_at INTEGER NOT NULL);

CREATE TABLE exports (user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, month TEXT NOT NULL, kind TEXT NOT NULL, key TEXT NOT NULL, created_at INTEGER NOT NULL, PRIMARY KEY (user_id, month, kind, key));
CREATE INDEX exports_created ON exports(created_at);

CREATE TABLE emails (
  id TEXT PRIMARY KEY, user_id TEXT, address TEXT NOT NULL, kind TEXT NOT NULL, subject TEXT NOT NULL, html TEXT NOT NULL,
  send_at INTEGER NOT NULL, sent_at INTEGER, tries INTEGER NOT NULL DEFAULT 0, error TEXT
);
CREATE INDEX emails_due ON emails(sent_at, send_at);
CREATE UNIQUE INDEX emails_once ON emails(user_id, kind) WHERE kind IN ('welcome', 'nudge', 'open', 'founding');

CREATE TABLE trends (id TEXT PRIMARY KEY, title TEXT NOT NULL, about TEXT NOT NULL DEFAULT '', source TEXT NOT NULL, url TEXT NOT NULL, rank INTEGER NOT NULL, fetched_at INTEGER NOT NULL);
CREATE TABLE counters (key TEXT PRIMARY KEY, n INTEGER NOT NULL, expires_at INTEGER NOT NULL); -- rate limits
CREATE TABLE stats (day TEXT NOT NULL, name TEXT NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (day, name)); -- anonymous counts
CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
