CREATE TABLE IF NOT EXISTS message_request_messages (
  id TEXT PRIMARY KEY,
  request_id TEXT NOT NULL REFERENCES message_requests(id) ON DELETE CASCADE,
  sender_id TEXT NOT NULL,
  body TEXT NOT NULL CHECK(length(body) BETWEEN 1 AND 4000),
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_request_messages ON message_request_messages(request_id,created_at);
