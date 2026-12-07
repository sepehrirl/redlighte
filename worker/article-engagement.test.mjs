import test from 'node:test';
import assert from 'node:assert/strict';
import { webcrypto } from 'node:crypto';
import { handleArticleEngagement } from './article-engagement.js';

if (!globalThis.crypto) globalThis.crypto = webcrypto;

class FakeD1 {
  likes = [];
  comments = [];

  prepare(sql) {
    const db = this;
    return {
      bind(...params) {
        return {
          async first() {
            if (sql.includes('COUNT(*) AS likes')) {
              return { likes: db.likes.filter(row => row.article_slug === params[0]).length };
            }
            if (sql.includes('SELECT 1 AS liked')) {
              return db.likes.some(row => row.article_slug === params[0] && row.user_id === params[1])
                ? { liked: 1 } : null;
            }
            throw new Error('Unexpected first() SQL: ' + sql);
          },
          async all() {
            if (sql.includes('FROM article_comments')) {
              const results = db.comments
                .filter(row => row.article_slug === params[0])
                .sort((a, b) => b.created_at.localeCompare(a.created_at))
                .slice(0, 100)
                .map(row => ({
                  id: row.id,
                  userId: row.user_id,
                  username: row.username,
                  name: row.display_name,
                  text: row.text,
                  createdAt: row.created_at,
                }));
              return { results };
            }
            throw new Error('Unexpected all() SQL: ' + sql);
          },
          async run() {
            if (sql.includes('INSERT OR IGNORE INTO article_likes')) {
              const [article_slug, user_id, username, created_at] = params;
              if (!db.likes.some(row => row.article_slug === article_slug && row.user_id === user_id)) {
                db.likes.push({ article_slug, user_id, username, created_at });
              }
              return { success: true };
            }
            if (sql.includes('DELETE FROM article_likes')) {
              db.likes = db.likes.filter(row => !(row.article_slug === params[0] && row.user_id === params[1]));
              return { success: true };
            }
            if (sql.includes('INSERT INTO article_comments')) {
              const [id, article_slug, user_id, username, display_name, text, created_at] = params;
              db.comments.push({ id, article_slug, user_id, username, display_name, text, created_at });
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
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const signature = new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(payload)));
  const hex = [...signature].map(value => value.toString(16).padStart(2, '0')).join('');
  return `${payload}.${hex}`;
}

function request(path, { method = 'GET', body, cookie } = {}) {
  const headers = new Headers({ Origin: 'https://redlighte.ir' });
  if (body) headers.set('Content-Type', 'application/json');
  if (cookie) headers.set('Cookie', `redlighte_session=${cookie}`);
  return new Request(`https://redlighte.ir${path}`, {
    method,
    headers,
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
}

function environment(db) {
  return { ARTICLES_DB: db, AUTH_SECRET: 'test-secret', GITHUB_TOKEN: 'test-github-token' };
}

test('D1 GET preserves the legacy response shape and returns the latest 100 comments', async () => {
  const db = new FakeD1();
  db.likes.push({ article_slug: 'test-article', user_id: 'user-1' });
  for (let i = 0; i < 105; i++) {
    db.comments.push({
      id: `comment-${i}`,
      article_slug: 'test-article',
      user_id: 'user-2',
      username: 'bob',
      display_name: 'Bob',
      text: `Comment ${i}`,
      created_at: new Date(Date.UTC(2026, 0, 1, 0, i)).toISOString(),
    });
  }
  const cookie = await signedCookie({ id: 'user-1', username: 'alice', name: 'Alice' });
  const response = await handleArticleEngagement(
    request('/api/articles/engagement?slug=test-article', { cookie }),
    environment(db),
    new URL('https://redlighte.ir/api/articles/engagement?slug=test-article'),
  );
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.deepEqual(Object.keys(body).sort(), ['comments', 'liked', 'likes']);
  assert.equal(body.likes, 1);
  assert.equal(body.liked, true);
  assert.equal(body.comments.length, 100);
  assert.equal(body.comments[0].id, 'comment-5');
  assert.equal(body.comments.at(-1).id, 'comment-104');
  assert.equal(response.headers.get('Cache-Control'), 'no-store');
});

test('D1 likes are idempotent and unlike removes only the current user', async () => {
  const db = new FakeD1();
  db.likes.push({ article_slug: 'test-article', user_id: 'user-2', username: 'bob' });
  const cookie = await signedCookie({ id: 'user-1', username: 'alice', name: 'Alice' });
  const likeRequest = () => request('/api/articles/engagement', {
    method: 'POST', cookie, body: { action: 'like', slug: 'test-article' },
  });
  let response = await handleArticleEngagement(likeRequest(), environment(db), new URL('https://redlighte.ir/api/articles/engagement'));
  let body = await response.json();
  assert.equal(body.likes, 2);
  assert.equal(body.liked, true);
  response = await handleArticleEngagement(likeRequest(), environment(db), new URL('https://redlighte.ir/api/articles/engagement'));
  body = await response.json();
  assert.equal(body.likes, 2);
  assert.equal(db.likes.length, 2);

  response = await handleArticleEngagement(
    request('/api/articles/engagement', { method: 'POST', cookie, body: { action: 'unlike', slug: 'test-article' } }),
    environment(db),
    new URL('https://redlighte.ir/api/articles/engagement'),
  );
  body = await response.json();
  assert.equal(body.likes, 1);
  assert.equal(body.liked, false);
  assert.equal(db.likes[0].user_id, 'user-2');
});

test('D1 comments store the verified session identity and preserve the old response fields', async () => {
  const db = new FakeD1();
  const cookie = await signedCookie({ id: 'user-1', username: 'alice', name: 'Alice' });
  const response = await handleArticleEngagement(
    request('/api/articles/engagement', {
      method: 'POST',
      cookie,
      body: { action: 'comment', slug: 'test-article', text: '  سلام ردلایت  ' },
    }),
    environment(db),
    new URL('https://redlighte.ir/api/articles/engagement'),
  );
  const body = await response.json();
  assert.equal(response.status, 201);
  assert.equal(body.ok, true);
  assert.equal(body.comments.length, 1);
  assert.equal(body.comments[0].userId, 'user-1');
  assert.equal(body.comments[0].username, 'alice');
  assert.equal(body.comments[0].name, 'Alice');
  assert.equal(body.comments[0].text, 'سلام ردلایت');
});

test('D1 rejects unauthenticated writes and comments over 1000 characters', async () => {
  const db = new FakeD1();
  let response = await handleArticleEngagement(
    request('/api/articles/engagement', { method: 'POST', body: { action: 'like', slug: 'test-article' } }),
    environment(db),
    new URL('https://redlighte.ir/api/articles/engagement'),
  );
  assert.equal(response.status, 401);

  const cookie = await signedCookie({ id: 'user-1', username: 'alice', name: 'Alice' });
  response = await handleArticleEngagement(
    request('/api/articles/engagement', {
      method: 'POST',
      cookie,
      body: { action: 'comment', slug: 'test-article', text: 'x'.repeat(1001) },
    }),
    environment(db),
    new URL('https://redlighte.ir/api/articles/engagement'),
  );
  assert.equal(response.status, 413);
  assert.equal(db.comments.length, 0);
});

test('D1 handler supports OPTIONS and rejects malformed article slugs', async () => {
  const db = new FakeD1();
  let response = await handleArticleEngagement(
    request('/api/articles/engagement', { method: 'OPTIONS' }),
    environment(db),
    new URL('https://redlighte.ir/api/articles/engagement'),
  );
  assert.equal(response.status, 204);
  assert.equal(response.headers.get('Access-Control-Allow-Methods'), 'GET,POST,OPTIONS');

  response = await handleArticleEngagement(
    request('/api/articles/engagement?slug=../invalid'),
    environment(db),
    new URL('https://redlighte.ir/api/articles/engagement?slug=../invalid'),
  );
  assert.equal(response.status, 400);
});
