import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const registryFiles = [
  'articles/data/articles.json',
  'articles/data/articles-more.json',
  'articles/data/articles-game.json',
  'articles/data/articles-redlighte.json',
];
const sitemapPath = path.join(root, 'sitemap.xml');
const errors = [];
const warnings = [];
const seenSlugs = new Set();
const seenUrls = new Set();
const published = [];

const fail = (message) => errors.push(message);
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');
const getCanonical = (html) =>
  html.match(/<link\b(?=[^>]*\brel=["']canonical["'])(?=[^>]*\bhref=["']([^"']+)["'])[^>]*>/i)?.[1] ?? '';
const getRobots = (html) =>
  html.match(/<meta\b(?=[^>]*\bname=["']robots["'])(?=[^>]*\bcontent=["']([^"']+)["'])[^>]*>/i)?.[1] ?? '';
const getTitle = (html) => html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1]?.trim() ?? '';
const getDescription = (html) =>
  html.match(/<meta\b(?=[^>]*\bname=["']description["'])(?=[^>]*\bcontent=["']([^"']+)["'])[^>]*>/i)?.[1] ?? '';

for (const file of registryFiles) {
  const fullPath = path.join(root, file);
  if (!fs.existsSync(fullPath)) {
    fail(`Missing registry: ${file}`);
    continue;
  }
  let registry;
  try {
    registry = JSON.parse(read(file));
  } catch (error) {
    fail(`Invalid JSON in ${file}: ${error.message}`);
    continue;
  }
  if (!Array.isArray(registry.articles)) {
    fail(`Registry has no articles array: ${file}`);
    continue;
  }

  for (const article of registry.articles) {
    if (article.status !== 'published') continue;
    published.push({ ...article, registry: file });
    const label = `${file} :: ${article.slug || article.id || 'unknown'}`;
    const checks = [
      ['title', typeof article.title === 'string' && article.title.trim().length >= 15 && article.title.length <= 90],
      ['description', typeof article.description === 'string' && article.description.trim().length >= 70 && article.description.length <= 180],
      ['slug', /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(article.slug || '')],
      ['canonical registry URL', article.url === `/articles/${article.slug}/`],
      ['category', /^[a-z0-9-]+$/.test(article.category || '')],
      ['at least two tags', Array.isArray(article.tags) && article.tags.length >= 2],
      ['author', Boolean(article.author)],
      ['publishedAt', /^\d{4}-\d{2}-\d{2}$/.test(article.publishedAt || '')],
      ['updatedAt', /^\d{4}-\d{2}-\d{2}$/.test(article.updatedAt || '')],
      ['readingTime', Number.isInteger(article.readingTime) && article.readingTime > 0],
    ];
    for (const [name, valid] of checks) if (!valid) fail(`${label}: invalid ${name}`);

    if (seenSlugs.has(article.slug)) fail(`Duplicate published slug: ${article.slug}`);
    seenSlugs.add(article.slug);
    if (seenUrls.has(article.url)) fail(`Duplicate published URL: ${article.url}`);
    seenUrls.add(article.url);

    const pagePath = path.join(root, 'articles', article.slug || '', 'index.html');
    if (!fs.existsSync(pagePath)) {
      fail(`${label}: missing page file articles/${article.slug}/index.html`);
      continue;
    }
    const html = fs.readFileSync(pagePath, 'utf8');
    const canonical = getCanonical(html);
    const robots = getRobots(html).toLowerCase();
    if (canonical !== `https://redlighte.ir${article.url}`) fail(`${label}: canonical mismatch (${canonical || 'missing'})`);
    if (!robots.includes('index') || robots.includes('noindex')) fail(`${label}: page must be indexable`);
    if (!getTitle(html)) fail(`${label}: missing HTML title`);
    if (!getDescription(html)) fail(`${label}: missing meta description`);
    if ((html.match(/<h1\b/gi) || []).length !== 1) fail(`${label}: expected exactly one H1`);
    if (!/"@type"\s*:\s*"Article"/.test(html)) fail(`${label}: missing Article JSON-LD`);
  }
}

if (!fs.existsSync(sitemapPath)) {
  fail('Missing sitemap.xml');
} else {
  const sitemap = read('sitemap.xml');
  const sitemapUrls = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1]);
  if (sitemapUrls.length !== new Set(sitemapUrls).size) fail('sitemap.xml contains duplicate URLs');
  for (const article of published) {
    const expected = `https://redlighte.ir${article.url}`;
    if (!sitemapUrls.includes(expected)) fail(`Published article missing from sitemap: ${expected}`);
  }
  if (!sitemap.includes('<urlset')) fail('sitemap.xml has no urlset root');
  console.log(`Sitemap: ${sitemapUrls.length} URL(s); published articles: ${published.length}`);
}

console.log(`Checked ${published.length} published articles across ${registryFiles.length} registries.`);
for (const warning of warnings) console.warn(`WARN ${warning}`);
for (const error of errors) console.error(`FAIL ${error}`);
if (errors.length) {
  console.error(`\nSEO validation failed with ${errors.length} error(s).`);
  process.exitCode = 1;
} else {
  console.log('SEO validation passed.');
}
