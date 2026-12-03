export const FEED_URLS = Object.freeze([
  '/articles/data/articles.json',
  '/articles/data/articles-more.json',
  '/articles/data/articles-redlighte.json',
  '/articles/data/articles-game.json',
]);
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const CATEGORY = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
function isDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(\`${value}T00:00:00Z\`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}
function dateValue(article) {
  return Date.parse(\`${article.updatedAt || article.publishedAt}T00:00:00Z\`) || 0;
}
export function normalizeArticle(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const slug = String(raw.slug || raw.id || '').trim();
  const title = typeof raw.title === 'string' ? raw.title.trim() : '';
  const description = typeof raw.description === 'string' ? raw.description.trim() : '';
  const category = typeof raw.category === 'string' ? raw.category.trim() : '';
  const publishedAt = raw.publishedAt;
  const updatedAt = raw.updatedAt || publishedAt;
  if (!SLUG.test(slug) || raw.status !== 'published') return null;
  if (!title || !description || !CATEGORY.test(category)) return null;
  if (!isDate(publishedAt) || !isDate(updatedAt)) return null;
  if (raw.url !== \`/articles/${slug}/\`) return null;
  const readingTime = Number(raw.readingTime);
  if (!Number.isInteger(readingTime) || readingTime < 1 || readingTime > 180) return null;
  return {
    ...raw, id: String(raw.id || slug), slug, title, description, category,
    publishedAt, updatedAt, readingTime,
    tags: Array.isArray(raw.tags) ? raw.tags.filter(value => typeof value === 'string') : [],
    keywords: Array.isArray(raw.keywords) ? raw.keywords.filter(value => typeof value === 'string') : [],
  };
}
export function sortNewest(a, b) {
  const dateA = Date.parse(\`${a.publishedAt || a.updatedAt || ''}T00:00:00Z\`) || 0;
  const dateB = Date.parse(\`${b.publishedAt || b.updatedAt || ''}T00:00:00Z\`) || 0;
  return dateB - dateA || a.title.localeCompare(b.title, 'fa');
}
export function mergeFeeds(payloads) {
  const bySlug = new Map();
  for (const payload of payloads) {
    if (!Array.isArray(payload?.articles)) continue;
    for (const raw of payload.articles) {
      const article = normalizeArticle(raw);
      if (!article) continue;
      const previous = bySlug.get(article.slug);
      if (!previous || dateValue(article) > dateValue(previous)) bySlug.set(article.slug, article);
    }
  }
  return [...bySlug.values()].sort(sortNewest);
}
export async function loadFeeds(urls = FEED_URLS, fetcher = globalThis.fetch) {
  if (typeof fetcher !== 'function') throw new TypeError('A fetch function is required.');
  const results = await Promise.allSettled(urls.map(async url => {
    const response = await fetcher(url, { headers: { Accept: 'application/json' }, cache: 'no-cache' });
    if (!response?.ok) throw new Error(\`Feed request failed: ${url}\`);
    const payload = await response.json();
    if (!payload || !Array.isArray(payload.articles)) throw new Error(\`Invalid feed payload: ${url}\`);
    return payload;
  }));
  const payloads = results.filter(result => result.status === 'fulfilled').map(result => result.value);
  const loadedSources = payloads.length;
  return { articles: mergeFeeds(payloads), loadedSources, failedSources: results.length - loadedSources };
}
export function normalizeSearchText(value = '') {
  return String(value).normalize('NFKC').toLocaleLowerCase('fa')
    .replace(/[يى]/g, 'ی').replace(/ك/g, 'ک')
    .replace(/[\u200c\u200f\u202a-\u202e]/g, ' ').replace(/\s+/g, ' ').trim();
}
export function searchArticles(articles, query = '', category = 'all') {
  const needle = normalizeSearchText(query);
  return articles.filter(article => {
    if (category !== 'all' && article.category !== category) return false;
    if (!needle) return true;
    const haystack = normalizeSearchText([
      article.title, article.description, article.category,
      ...(article.tags || []), ...(article.keywords || []),
    ].join(' '));
    return haystack.includes(needle);
  }).sort(sortNewest);
}
export function escapeHtml(value = '') {
  return String(value).replace(/[&<>"']/g, character => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[character]);
}
export function formatFaDate(value) {
  try {
    return new Intl.DateTimeFormat('fa-IR', { year: 'numeric', month: 'long', day: 'numeric' })
      .format(new Date(\`${value}T00:00:00\`));
  } catch { return value; }
}
