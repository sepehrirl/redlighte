CREATE TABLE IF NOT EXISTS article_content (
  slug TEXT PRIMARY KEY NOT NULL,
  body_markdown TEXT NOT NULL,
  source_links_json TEXT NOT NULL DEFAULT '[]' CHECK(json_valid(source_links_json)),
  FOREIGN KEY(slug) REFERENCES articles(slug) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS article_sources (
  url TEXT PRIMARY KEY NOT NULL,
  slug TEXT NOT NULL,
  source_name TEXT NOT NULL,
  published_at TEXT,
  FOREIGN KEY(slug) REFERENCES articles(slug) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_article_sources_slug ON article_sources(slug);

CREATE TABLE IF NOT EXISTS article_publish_runs (
  id TEXT PRIMARY KEY NOT NULL,
  scheduled_at TEXT NOT NULL,
  started_at TEXT NOT NULL,
  completed_at TEXT,
  status TEXT NOT NULL CHECK(status IN ('running','published','skipped','failed')),
  slug TEXT,
  source_count INTEGER NOT NULL DEFAULT 0,
  message TEXT
);

CREATE TABLE IF NOT EXISTS article_publisher_lock (
  id INTEGER PRIMARY KEY CHECK(id = 1),
  lock_token TEXT NOT NULL,
  locked_until TEXT NOT NULL
);
