-- Articles D1: metadata index and user library/engagement.
-- Article slugs intentionally have no FK to articles: legacy detail pages
-- outside the current feed registries must remain engageable/bookmarkable.

CREATE TABLE IF NOT EXISTS articles (
  slug TEXT PRIMARY KEY NOT NULL CHECK(length(slug) BETWEEN 1 AND 120),
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  category TEXT NOT NULL,
  published_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  reading_time INTEGER NOT NULL CHECK(reading_time BETWEEN 1 AND 180),
  canonical_path TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'published' CHECK(status IN ('draft', 'published', 'archived')),
  metadata_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_articles_published
  ON articles(status, published_at DESC);

CREATE INDEX IF NOT EXISTS idx_articles_category
  ON articles(category, status, published_at DESC);

CREATE TABLE IF NOT EXISTS article_tags (
  article_slug TEXT NOT NULL,
  tag TEXT NOT NULL,
  PRIMARY KEY(article_slug, tag),
  FOREIGN KEY(article_slug) REFERENCES articles(slug) ON DELETE CASCADE
) WITHOUT ROWID;

CREATE INDEX IF NOT EXISTS idx_article_tags_tag
  ON article_tags(tag, article_slug);

CREATE TABLE IF NOT EXISTS article_likes (
  article_slug TEXT NOT NULL,
  user_id TEXT NOT NULL,
  username TEXT NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY(article_slug, user_id)
) WITHOUT ROWID;

CREATE INDEX IF NOT EXISTS idx_article_likes_article
  ON article_likes(article_slug, created_at DESC);

CREATE TABLE IF NOT EXISTS article_comments (
  id TEXT PRIMARY KEY NOT NULL,
  article_slug TEXT NOT NULL,
  user_id TEXT NOT NULL,
  username TEXT NOT NULL,
  display_name TEXT NOT NULL,
  text TEXT NOT NULL CHECK(length(trim(text)) BETWEEN 1 AND 1000),
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_article_comments_recent
  ON article_comments(article_slug, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_article_comments_user
  ON article_comments(user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS article_bookmarks (
  user_id TEXT NOT NULL,
  article_slug TEXT NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY(user_id, article_slug)
) WITHOUT ROWID;

CREATE INDEX IF NOT EXISTS idx_article_bookmarks_user
  ON article_bookmarks(user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS article_reading_history (
  user_id TEXT NOT NULL,
  article_slug TEXT NOT NULL,
  progress_percent INTEGER NOT NULL DEFAULT 0 CHECK(progress_percent BETWEEN 0 AND 100),
  last_opened_at TEXT NOT NULL,
  completed_at TEXT,
  PRIMARY KEY(user_id, article_slug)
) WITHOUT ROWID;

CREATE INDEX IF NOT EXISTS idx_article_history_recent
  ON article_reading_history(user_id, last_opened_at DESC);

CREATE TABLE IF NOT EXISTS article_user_preferences (
  user_id TEXT PRIMARY KEY NOT NULL,
  followed_categories_json TEXT NOT NULL DEFAULT '[]' CHECK(json_valid(followed_categories_json)),
  followed_tags_json TEXT NOT NULL DEFAULT '[]' CHECK(json_valid(followed_tags_json)),
  updated_at TEXT NOT NULL
);
