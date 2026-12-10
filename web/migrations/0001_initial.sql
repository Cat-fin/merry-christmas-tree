CREATE TABLE trees (
  id TEXT PRIMARY KEY,
  owner_hash TEXT NOT NULL UNIQUE,
  background TEXT NOT NULL DEFAULT 'snow',
  lights TEXT NOT NULL DEFAULT 'gold',
  topper TEXT NOT NULL DEFAULT 'star',
  welcome TEXT NOT NULL DEFAULT '愿冬夜的灯，照见每一份心意。',
  created_at INTEGER NOT NULL
) WITHOUT ROWID;

CREATE TABLE sessions (
  digest TEXT PRIMARY KEY,
  tree_id TEXT NOT NULL REFERENCES trees(id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL
) WITHOUT ROWID;

CREATE INDEX sessions_expiry ON sessions (expires_at);

CREATE TABLE uploads (
  id TEXT PRIMARY KEY,
  tree_id TEXT NOT NULL REFERENCES trees(id) ON DELETE CASCADE,
  digest TEXT NOT NULL,
  mime TEXT NOT NULL,
  byte_count INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
) WITHOUT ROWID;

CREATE INDEX uploads_expiry ON uploads (tree_id, expires_at);

CREATE TABLE upload_parts (
  upload_id TEXT NOT NULL REFERENCES uploads(id) ON DELETE CASCADE,
  part INTEGER NOT NULL,
  contents BLOB NOT NULL,
  PRIMARY KEY (upload_id, part)
) WITHOUT ROWID;

CREATE TABLE greetings (
  id TEXT PRIMARY KEY,
  tree_id TEXT NOT NULL REFERENCES trees(id) ON DELETE CASCADE,
  anchor TEXT NOT NULL,
  nonce TEXT NOT NULL,
  style INTEGER NOT NULL,
  body TEXT NOT NULL,
  media_a TEXT UNIQUE REFERENCES uploads(id),
  media_b TEXT UNIQUE REFERENCES uploads(id),
  created_at INTEGER NOT NULL,
  UNIQUE (tree_id, anchor),
  UNIQUE (tree_id, nonce)
) WITHOUT ROWID;
