CREATE TABLE IF NOT EXISTS image_generation_usage (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  completed_at INTEGER,
  status TEXT NOT NULL CHECK(status IN ('reserved', 'completed', 'refunded')),
  object_key TEXT
);

CREATE INDEX IF NOT EXISTS idx_image_generation_usage_user_created
  ON image_generation_usage(user_id, created_at DESC, status);
