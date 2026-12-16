CREATE TABLE IF NOT EXISTS privacy_deletion_requests (
  account_id TEXT PRIMARY KEY,
  username TEXT NOT NULL,
  request_id TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL CHECK(status IN ('pending', 'completed', 'rejected')),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_privacy_deletion_requests_status_created
  ON privacy_deletion_requests(status, created_at);
