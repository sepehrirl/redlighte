import { readFile } from 'node:fs/promises';
import test from 'node:test';
import assert from 'node:assert/strict';
import { FEED_URLS, escapeHtml, formatFaDate, loadFeeds, mergeFeeds, normalizeSearchText, searchArticles } from '../feed-core.mjs';
const article = (overrides = {}) => ({
  id: 'ai-basics', slug: 'ai-basics', title: 'هوش مصنوعی چیست؟',
  description: 'راهنمای ساده هوش مصنوعی برای شروع.', category: 'ai',
  tags: ['هوش مصنوعی'], keywords: ['AI'], author: 'Redlighte',
  publishedAt: '2026-09-01', updatedAt: '2026-09-02', readingTime: 5,
  url: '/articles/ai-basics/', status: 'published', ...overrides,
});
test('all four legacy registries remain the feed sources', () => {
  assert.equal(FEED_URLS.length, 4);
  assert.ok(FEED_URLS.includes('/articles/data/articles.json'));
  assert.ok(FEED_URLS.includes('/articles/data/articles-game.json'));
});
test('all currently published registry records pass feed validation', async () => {
  const files = ['articles.json', 'articles-more.json', 'articles-redlighte.json', 'articles-game.json'];
  const payloads = await Promise.all(files.map(async file => JSON.parse(await readFile(new URL(\`../data/${file}\`, import.meta.url), 'utf8'))));
  const articles = mergeFeeds(payloads);
  assert.equal(articles.length, 37);
  assert.equal(new Set(articles.map(item => item.slug)).size, 37);
});
test('mergeFeeds accepts valid published articles and rejects malformed or draft records', () => {
  const result = mergeFeeds([{ articles: [
    article(), article({ slug: '../unsafe', id: '../unsafe', url: '/../unsafe/' }),
    article({ status: 'draft', slug: 'draft-one', id: 'draft-one', url: '/articles/draft-one/' }),
    article({ url: 'https://evil.example/article/' }), article({ title: '   ' }),
  ] }]);
  assert.equal(result.length, 1);
  assert.equal(result[0].slug, 'ai-basics');
});
test('mergeFeeds deduplicates by slug and keeps the most recently updated record', () => {
  const result = mergeFeeds([
    { articles: [article({ title: 'نسخه قدیمی', updatedAt: '2026-09-02' })] },
    { articles: [article({ title: 'نسخه تازه', updatedAt: '2026-09-05' })] },
  ]);
  assert.equal(result.length, 1);
  assert.equal(result[0].title, 'نسخه تازه');
});
test('mergeFeeds sorts newest articles first', () => {
  const result = mergeFeeds([{ articles: [
    article({ slug: 'older', id: 'older', url: '/articles/older/', publishedAt: '2026-08-01', updatedAt: '2026-08-01' }),
    article({ slug: 'newer', id: 'newer', url: '/articles/newer/', publishedAt: '2026-09-01', updatedAt: '2026-09-01' }),
  ] }]);
  assert.deepEqual(result.map(x => x.slug), ['newer', 'older']);
});
test('searchArticles normalizes Persian/Arabic letter variants and respects category', () => {
  const items = [article({ title: 'یادگیری هوش مصنوعی', category: 'ai' }), article({
    id: 'tech', slug: 'tech', title: 'تکنولوژی', description: 'فناوری روز', category: 'technology',
    url: '/articles/tech/', publishedAt: '2026-09-01', updatedAt: '2026-09-01',
  })];
  assert.equal(normalizeSearchText('يادگيري كد'), 'یادگیری کد');
  assert.equal(searchArticles(items, 'يادگيري', 'ai').length, 1);
  assert.equal(searchArticles(items, 'تکنولوژی', 'ai').length, 0);
});
test('loadFeeds tolerates one failed registry and reports partial availability', async () => {
  const fetcher = async url => {
    if (url.endsWith('articles-more.json')) throw new Error('offline');
    const slug = url.split('/').pop().replace('.json', '');
    return { ok: true, json: async () => ({ articles: [article({ slug, id: slug, url: \`/articles/${slug}/\` })] }) };
  };
  const result = await loadFeeds(FEED_URLS, fetcher);
  assert.equal(result.loadedSources, 3);
  assert.equal(result.failedSources, 1);
  assert.equal(result.articles.length, 3);
});
test('loadFeeds returns an empty result when every registry fails', async () => {
  const result = await loadFeeds(FEED_URLS, async () => { throw new Error('offline'); });
  assert.deepEqual(result.articles, []);
  assert.equal(result.loadedSources, 0);
  assert.equal(result.failedSources, 4);
});
test('escapeHtml protects rendered metadata and formatFaDate is stable for invalid dates', () => {
  assert.equal(escapeHtml('<script>&"'), '&lt;script&gt;&amp;&quot;');
  assert.equal(formatFaDate('not-a-date'), 'not-a-date');
});
