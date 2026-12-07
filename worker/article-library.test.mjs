import test from 'node:test';
import assert from 'node:assert/strict';
import { webcrypto } from 'node:crypto';
import { handleArticleLibrary } from './article-library.js';

if (!globalThis.crypto) globalThis.crypto = webcrypto;

class FakeD1 {
  bookmarks = [];
  history = [];
  preferences = new Map();

  prepare(sql) {
    const db = this;
    return {
      bind(...params) {
        return {
          async first() {
            if (sql.includes('SELECT 1 AS bookmarked')) {
              return db.bookmarks.some(row => row.user_id === params[0] && row.article_slug === params[1])
                ? { bookmarked: 1 } : null;
            }
            if (sql.includes('FROM article_user_preferences')) {
              const row = db.preferences.get(params[0]);
              return row ? {
                followed_categories_json: row.followed_categories_json,
                followed_tags_json: row.followed_tags_json,
                updated_at: row.updated_at,
              } : null;
            }
            throw new Error('Unexpected first() SQL: ' + sql);
          },
          async all() {
            if (sql.includes('FROM article_bookmarks')) {
              return { results: db.bookmarks.filter(row => row.user_id === params[0]).map(row => ({
                slug: row.article_slug, createdAt: row.created_at, title: row.title || null,
              })) };
            }
            if (sql.includes('FROM article_reading_history')) {
              return { results: db.history.filter(row => row.user_id === params[0]).map(row => ({
                slug: row.article_slug, progressPercent: row.progress_percent,
                lastOpenedAt: row.last_opened_at, completedAt: row.completed_at,
              })) };
            }
            throw new Error('Unexpected all() SQL: ' + sql);
          },
          async run() {
            if (sql.includes('INSERT OR IGNORE INTO article_bookmarks')) {
              const [user_id, article_slug, created_at] = params;
              if (!db.bookmarks.some(row => row.user_id === user_id && row.article_slug === article_slug)) {
                db.bookmarks.push({ user_id, article_slug, created_at });
              }
              return { success: true };
            }
            if (sql.includes('DELETE FROM article_bookmarks')) {
              db.bookmarks = db.bookmarks.filter(row => !(row.user_id === params[0] && row.article_slug === params[1]));
              return { success: true };
            }
            if (sql.includes('INSERT INTO article_reading_history')) {
              const [user_id, article_slug, progress_percent, last_opened_at, completed_at] = params;
              const existing = db.history.find(row => row.user_id === user_id && row.article_slug === article_slug);
              if (existing) {
                existing.progress_percent = progress_percent;
                existing.last_opened_at = last_opened_at;
                if (progress_percent === 100) existing.completed_at = last_opened_at;
              } else {
                db.history.push({ user_id, article_slug, progress_percent, last_opened_at, completed_at });
              }
              return { success: true };
            }
            if (sql.includes('INSERT INTO article_user_preferences')) {
              const [user_id, followed_categories_json, followed_tags_json, updated_at] = params;
              db.preferences.set(user_id, { followed_categories_json, followed_tags_json, updated_at });
              return { success: true };
            }
            throw new Error('Unexpected run() SQL: ' + sql);
          },
        };
      },
    };
  }
}

async function signedCookie(user, secret = 'test-secret') {
  const payload = btoa(JSON.stringify({ ...user, exp: Date.now() + 60_000 }));
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const signature = new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(payload)));
  const hex = [...signature].map(value => value.toString(16).padStart(2, '0')).join('');
  return payload + '.' + hex;
}

function request(path, { method = 'GET', body, cookie } = {}) {
  const headers = new Headers({ Origin: 'https://redlighte.ir' });
  if (body) headers.set('Content-Type', 'application/json');
  if (cookie) headers.set('Cookie', 'redlighte_session=' + cookie);
  return new Request('https://redlighte.ir' + path, {
    method, headers, ...(body ? { body: JSON.stringify(body) } : {}),
  });
}

function env(db) {
  return { ARTICLES_DB: db, AUTH_SECRET: 'test-secret', GITHUB_TOKEN: 'test-github-token' };
}

test('library endpoints require the existing Redlighte session', async () => {
  const response = await handleArticleLibrary(
    request('/api/articles/me/bookmarks'),
    env(new FakeD1()),
    new URL('https://redlighte.ir/api/articles/me/bookmarks'),
  );
  assert.equal(response.status, 401);
});

test('bookmark writes are idempotent and scoped to the signed user ID', async () => {
  const db = new FakeD1();
  const cookie = await signedCookie({ id: 'user-1', username: 'alice', name: 'Alice' });
  const url = new URL('https://redlighte.ir/api/articles/ai-basics/bookmark');
  let response = await handleArticleLibrary(request('/api/articles/ai-basics/bookmark', { method: 'POST', cookie }), env(db), url);
  assert.deepEqual(await response.json(), { ok: true, bookmarked: true });
  await handleArticleLibrary(request('/api/articles/ai-basics/bookmark', { method: 'POST', cookie }), env(db), url);
  assert.equal(db.bookmarks.length, 1);
  assert.equal(db.bookmarks[0].user_id, 'user-1');

  response = await handleArticleLibrary(request('/api/articles/ai-basics/bookmark', { method: 'GET', cookie }), env(db), url);
  assert.deepEqual(await response.json(), { bookmarked: true });

  response = await handleArticleLibrary(request('/api/articles/ai-basics/bookmark', { method: 'DELETE', cookie }), env(db), url);
  assert.deepEqual(await response.json(), { ok: true, bookmarked: false });
  assert.equal(db.bookmarks.length, 0);
});

test('bookmark and history lists only return rows belonging to the current user', async () => {
  const db = new FakeD1();
  db.bookmarks.push(
    { user_id: 'user-1', article_slug: 'mine', created_at: '2026-12-01' },
    { user_id: 'user-2', article_slug: 'theirs', created_at: '2026-12-02' },
  );
  db.history.push(
    { user_id: 'user-1', article_slug: 'mine', progress_percent: 40, last_opened_at: '2026-12-01', completed_at: null },
    { user_id: 'user-2', article_slug: 'theirs', progress_percent: 90, last_opened_at: '2026-12-02', completed_at: null },
  );
  const cookie = await signedCookie({ id: 'user-1', username: 'alice' });
  let response = await handleArticleLibrary(
    request('/api/articles/me/bookmarks', { cookie }),
    env(db),
    new URL('https://redlighte.ir/api/articles/me/bookmarks'),
  );
  assert.deepEqual((await response.json()).data.map(row => row.slug), ['mine']);
  response = await handleArticleLibrary(
    request('/api/articles/me/history', { cookie }),
    env(db),
    new URL('https://redlighte.ir/api/articles/me/history'),
  );
  assert.deepEqual((await response.json()).data.map(row => row.slug), ['mine']);
});

test('reading progress validates percentages and records completion at 100', async () => {
  const db = new FakeD1();
  const cookie = await signedCookie({ id: 'user-1', username: 'alice' });
  const url = new URL('https://redlighte.ir/api/articles/ai-basics/progress');
  let response = await handleArticleLibrary(
    request('/api/articles/ai-basics/progress', { method: 'POST', cookie, body: { progressPercent: 101 } }),
    env(db), url,
  );
  assert.equal(response.status, 400);
  assert.equal(db.history.length, 0);

  response = await handleArticleLibrary(
    request('/api/articles/ai-basics/progress', { method: 'POST', cookie, body: { progressPercent: 40 } }),
    env(db), url,
  );
  assert.equal(response.status, 200);
  assert.equal(db.history[0].user_id, 'user-1');
  assert.equal(db.history[0].progress_percent, 40);
  assert.equal(db.history[0].completed_at, null);

  await handleArticleLibrary(
    request('/api/articles/ai-basics/progress', { method: 'POST', cookie, body: { progressPercent: 100 } }),
    env(db), url,
  );
  assert.equal(db.history[0].progress_percent, 100);
  assert.ok(db.history[0].completed_at);
});

test('preferences accept supported categories and unique tags, preserving omitted fields', async () => {
  const db = new FakeD1();
  const cookie = await signedCookie({ id: 'user-1', username: 'alice' });
  const url = new URL('https://redlighte.ir/api/articles/me/preferences');
  let response = await handleArticleLibrary(
    request('/api/articles/me/preferences', {
      method: 'PATCH', cookie,
      body: { followedCategories: ['ai', 'game', 'ai'], followedTags: ['هوش مصنوعی', 'هوش مصنوعی', 'Cloudflare'] },
    }),
    env(db), url,
  );
  let body = await response.json();
  assert.equal(response.status, 200);
  assert.deepEqual(body.followedCategories, ['ai', 'game']);
  assert.deepEqual(body.followedTags, ['هوش مصنوعی', 'Cloudflare']);

  response = await handleArticleLibrary(
    request('/api/articles/me/preferences', { method: 'PATCH', cookie, body: { followedCategories: ['unknown'] } }),
    env(db), url,
  );
  assert.equal(response.status, 400);

  response = await handleArticleLibrary(request('/api/articles/me/preferences', { cookie }), env(db), url);
  body = await response.json();
  assert.deepEqual(body.followedCategories, ['ai', 'game']);
  assert.deepEqual(body.followedTags, ['هوش مصنوعی', 'Cloudflare']);
});

test('library API returns correct CORS methods and rejects invalid slugs', async () => {
  const db = new FakeD1();
  const cookie = await signedCookie({ id: 'user-1', username: 'alice' });
  let response = await handleArticleLibrary(
    request('/api/articles/me/preferences', { method: 'OPTIONS' }),
    env(db),
    new URL('https://redlighte.ir/api/articles/me/preferences'),
  );
  assert.equal(response.status, 204);
  assert.equal(response.headers.get('Access-Control-Allow-Methods'), 'GET,POST,PATCH,DELETE,OPTIONS');

  response = await handleArticleLibrary(
    request('/api/articles/../bad/bookmark', { method: 'POST', cookie }),
    env(db),
    new URL('https://redlighte.ir/api/articles/../bad/bookmark'),
  );
  assert.equal(response.status, 404);
});
