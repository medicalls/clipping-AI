ALTER TABLE users ADD COLUMN lang TEXT NOT NULL DEFAULT 'en';

-- Accounts on other networks. The secret is encrypted before it is stored.
CREATE TABLE channels (id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, network TEXT NOT NULL, remote_id TEXT NOT NULL, title TEXT NOT NULL, secret TEXT NOT NULL, broken INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL, UNIQUE (user_id, network, remote_id));
CREATE TABLE pilots (id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, name TEXT NOT NULL, config TEXT NOT NULL, created_at INTEGER NOT NULL, reminded_for INTEGER);
CREATE INDEX pilots_user ON pilots(user_id);
CREATE TABLE posts (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, pilot_id TEXT, at INTEGER NOT NULL,
  status TEXT NOT NULL,         -- written, scheduled (the network has it), saved (downloaded to post by hand)
  title TEXT NOT NULL, post TEXT NOT NULL DEFAULT '', scenes TEXT NOT NULL DEFAULT '[]', url TEXT, created_at INTEGER NOT NULL
);
CREATE INDEX posts_user ON posts(user_id, at);
CREATE UNIQUE INDEX posts_slot ON posts(pilot_id, at) WHERE pilot_id IS NOT NULL;
DROP INDEX emails_once;
CREATE UNIQUE INDEX emails_once ON emails(user_id, kind) WHERE kind IN ('welcome', 'nudge', 'open', 'launch');
