import {
  articleCorsHeaders,
  articleJson,
  cleanArticleSlug,
  readArticleSession,
} from './article-engagement.js';

const MAX_LIST_ITEMS = 100;
const CATEGORIES = new Set(['ai', 'technology', 'tutorials', 'redlighte', 'game']);

export async function handleArticleLibrary(request, env, url) {
  const cors = articleCorsHeaders(request, 'GET,POST,PATCH,DELETE,OPTIONS');
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
  if (!env.ARTICLES_DB) return articleJson({ error: 'Article library is temporarily unavailable.' }, 503, cors);

  try {
    const session = await readArticleSession(request, env);
    const userId = String(session?.id || '');
    if (!userId) return articleJson({ error: 'Unauthorized.' }, 401, cors);

    const path = url.pathname;
    const db = env.ARTICLES_DB;

    if (path === '/api/articles/me/bookmarks') {
      if (request.method !== 'GET') return methodNotAllowed(cors, 'GET,OPTIONS');
      const result = await db.prepare(
        'SELECT b.article_slug AS slug, b.created_at AS createdAt, a.title, a.description, a.category, a.published_at AS publishedAt, a.canonical_path AS url, a.reading_time AS readingTime FROM article_bookmarks b LEFT JOIN articles a ON a.slug = b.article_slug WHERE b.user_id = ? ORDER BY b.created_at DESC LIMIT 100'
      ).bind(userId).all();
      return articleJson({ data: result?.results || [] }, 200, cors);
    }

    if (path === '/api/articles/me/history') {
      if (request.method !== 'GET') return methodNotAllowed(cors, 'GET,OPTIONS');
      const result = await db.prepare(
        'SELECT h.article_slug AS slug, h.progress_percent AS progressPercent, h.last_opened_at AS lastOpenedAt, h.completed_at AS completedAt, a.title, a.description, a.category, a.published_at AS publishedAt, a.canonical_path AS url, a.reading_time AS readingTime FROM article_reading_history h LEFT JOIN articles a ON a.slug = h.article_slug WHERE h.user_id = ? ORDER BY h.last_opened_at DESC LIMIT 100'
      ).bind(userId).all();
      return articleJson({ data: result?.results || [] }, 200, cors);
    }

    if (path === '/api/articles/me/preferences') {
      if (request.method === 'GET') {
        const row = await getPreferences(db, userId);
        return articleJson({
          followedCategories: row.followedCategories,
          followedTags: row.followedTags,
          updatedAt: row.updatedAt,
        }, 200, cors);
      }
      if (request.method === 'PATCH') return updatePreferences(request, db, userId, cors);
      return methodNotAllowed(cors, 'GET,PATCH,OPTIONS');
    }

    const bookmarkMatch = path.match(/^\/api\/articles\/([^/]+)\/bookmark$/);
    if (bookmarkMatch) {
      const slug = decodeSlug(bookmarkMatch[1]);
      if (!slug) return articleJson({ error: 'Article slug is invalid.' }, 400, cors);
      if (request.method === 'GET') {
        const row = await db.prepare(
          'SELECT 1 AS bookmarked FROM article_bookmarks WHERE user_id = ? AND article_slug = ? LIMIT 1'
        ).bind(userId, slug).first();
        return articleJson({ bookmarked: !!row }, 200, cors);
      }
      if (request.method === 'POST') {
        await db.prepare(
          'INSERT OR IGNORE INTO article_bookmarks (user_id, article_slug, created_at) VALUES (?, ?, ?)'
        ).bind(userId, slug, new Date().toISOString()).run();
        return articleJson({ ok: true, bookmarked: true }, 200, cors);
      }
      if (request.method === 'DELETE') {
        await db.prepare(
          'DELETE FROM article_bookmarks WHERE user_id = ? AND article_slug = ?'
        ).bind(userId, slug).run();
        return articleJson({ ok: true, bookmarked: false }, 200, cors);
      }
      return methodNotAllowed(cors, 'GET,POST,DELETE,OPTIONS');
    }

    const progressMatch = path.match(/^\/api\/articles\/([^/]+)\/progress$/);
    if (progressMatch) {
      if (request.method !== 'POST') return methodNotAllowed(cors, 'POST,OPTIONS');
      const slug = decodeSlug(progressMatch[1]);
      if (!slug) return articleJson({ error: 'Article slug is invalid.' }, 400, cors);
      const body = await request.json().catch(() => null);
      const progress = body?.progressPercent;
      if (typeof progress !== 'number' || !Number.isInteger(progress) || progress < 0 || progress > 100) {
        return articleJson({ error: 'Progress must be an integer from 0 to 100.' }, 400, cors);
      }
      const now = new Date().toISOString();
      await db.prepare(
        'INSERT INTO article_reading_history (user_id, article_slug, progress_percent, last_opened_at, completed_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT(user_id, article_slug) DO UPDATE SET progress_percent = excluded.progress_percent, last_opened_at = excluded.last_opened_at, completed_at = CASE WHEN excluded.progress_percent = 100 THEN excluded.last_opened_at ELSE article_reading_history.completed_at END'
      ).bind(userId, slug, progress, now, progress === 100 ? now : null).run();
      return articleJson({ ok: true, progressPercent: progress }, 200, cors);
    }

    return articleJson({ error: 'Not found.' }, 404, cors);
  } catch (error) {
    console.error('ARTICLE_LIBRARY_ERROR', error);
    return articleJson({ error: 'Article library is temporarily unavailable.' }, 500, cors);
  }
}

async function getPreferences(db, userId) {
  const row = await db.prepare(
    'SELECT followed_categories_json, followed_tags_json, updated_at FROM article_user_preferences WHERE user_id = ? LIMIT 1'
  ).bind(userId).first();
  return {
    followedCategories: parseArray(row?.followed_categories_json),
    followedTags: parseArray(row?.followed_tags_json),
    updatedAt: row?.updated_at || null,
  };
}

async function updatePreferences(request, db, userId, cors) {
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return articleJson({ error: 'A valid preferences object is required.' }, 400, cors);
  }
  if (body.followedCategories === undefined && body.followedTags === undefined) {
    return articleJson({ error: 'No preference fields were provided.' }, 400, cors);
  }

  const current = await getPreferences(db, userId);
  let categories = current.followedCategories;
  let tags = current.followedTags;

  if (body.followedCategories !== undefined) {
    const parsed = normalizeStringArray(body.followedCategories, 10, 32);
    if (parsed.error) return articleJson({ error: parsed.error }, 400, cors);
    if (parsed.values.some(value => !CATEGORIES.has(value))) {
      return articleJson({ error: 'One or more categories are not supported.' }, 400, cors);
    }
    categories = parsed.values;
  }

  if (body.followedTags !== undefined) {
    const parsed = normalizeStringArray(body.followedTags, 30, 50);
    if (parsed.error) return articleJson({ error: parsed.error }, 400, cors);
    tags = parsed.values;
  }

  const updatedAt = new Date().toISOString();
  await db.prepare(
    'INSERT INTO article_user_preferences (user_id, followed_categories_json, followed_tags_json, updated_at) VALUES (?, ?, ?, ?) ON CONFLICT(user_id) DO UPDATE SET followed_categories_json = excluded.followed_categories_json, followed_tags_json = excluded.followed_tags_json, updated_at = excluded.updated_at'
  ).bind(userId, JSON.stringify(categories), JSON.stringify(tags), updatedAt).run();

  return articleJson({
    ok: true,
    followedCategories: categories,
    followedTags: tags,
    updatedAt,
  }, 200, cors);
}

function normalizeStringArray(value, maxItems, maxLength) {
  if (!Array.isArray(value)) return { error: 'Preference values must be arrays.' };
  if (value.length > maxItems) return { error: 'Too many preference values.' };
  const values = [];
  for (const item of value) {
    if (typeof item !== 'string') return { error: 'Preference values must be text.' };
    const normalized = item.trim().normalize('NFKC');
    if (!normalized || normalized.length > maxLength || /[\u0000-\u001f]/.test(normalized)) {
      return { error: 'A preference value is invalid.' };
    }
    if (!values.includes(normalized)) values.push(normalized);
  }
  return { values };
}

function parseArray(value) {
  try {
    const parsed = JSON.parse(value || '[]');
    return Array.isArray(parsed) ? parsed.filter(item => typeof item === 'string') : [];
  } catch {
    return [];
  }
}

function decodeSlug(value) {
  try {
    return cleanArticleSlug(decodeURIComponent(value));
  } catch {
    return '';
  }
}

function methodNotAllowed(cors, allow) {
  return articleJson({ error: 'Method not allowed.' }, 405, { ...cors, Allow: allow });
}
