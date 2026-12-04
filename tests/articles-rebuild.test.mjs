import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const read = file => fs.readFileSync(file, 'utf8');

test('Articles rebuild homepage exposes editorial feed, topic filters and search', () => {
  const html = read('articles/index.html');
  for (const selector of ['id="filters"', 'id="search"', 'id="featured"', 'id="articles"', 'id="empty"', 'id="latest"']) {
    assert.ok(html.includes(selector), 'Missing homepage hook: ' + selector);
  }
  assert.match(html, /Redlighte Articles/);
  assert.match(html, /articles\.css\?v=20261204-accent-1/);
  assert.match(html, /articles\.js\?v=20261204-rebuild/);
});

test('Articles feed tolerates a failed registry and safely normalizes duplicate slugs', () => {
  const source = read('articles/articles.js');
  assert.doesNotThrow(() => new vm.Script(source));
  assert.match(source, /Promise\.allSettled/);
  assert.match(source, /function normalize\(rows\)/);
  assert.match(source, /function card\(a,i\)/);
  assert.match(source, /aria-pressed/);
});

test('Every article detail page receives the shared reading shell without changing auth or Messenger routes', () => {
  const worker = read('worker/index.js');
  assert.match(worker, /ARTICLE_SHELL_INJECT_ERROR/);
  assert.match(worker, /articles\/article-shell\.css/);
  assert.match(worker, /articles\/article-shell\.js/);
  assert.match(worker, /articles\/engagement\.js/);
  assert.match(worker, /url\.pathname\.startsWith\('\/api\/messenger\/'\)/);
  assert.match(worker, /url\.pathname==='\/api\/articles\/engagement'/);
});

test('Article reading shell parses and adds reading progress and a generated table of contents', () => {
  const source = read('articles/article-shell.js');
  assert.doesNotThrow(() => new vm.Script(source));
  assert.match(source, /ra-reading-progress/);
  assert.match(source, /ra-article-toc/);
  assert.match(source, /querySelectorAll\('h2,h3'\)/);
});

test('Articles PWA cache is versioned for the new home and reading shell', () => {
  const source = read('articles/sw.js');
  assert.match(source, /redlighte-articles-v8/);
  assert.match(source, /article-shell\.css/);
  assert.match(source, /article-shell\.js/);
  assert.doesNotThrow(() => new vm.Script(source));
});

test('Three new evergreen articles have matching static pages and feed records', () => {
  const data = JSON.parse(read('articles/data/articles.json'));
  for (const slug of ['local-ai-guide', 'digital-security-basics', 'verify-tech-news']) {
    assert.ok(data.articles.some(article => article.slug === slug), 'Missing feed record: ' + slug);
    const html = read('articles/' + slug + '/index.html');
    assert.match(html, /<article>/);
    assert.match(html, /application\/ld\+json/);
    assert.match(html, new RegExp('/articles/' + slug + '/'));
  }
});

test('Unified feed metadata registers all legacy archive pages without duplicate slugs', () => {
  const sources = [
    'articles/data/articles.json',
    'articles/data/articles-more.json',
    'articles/data/articles-redlighte.json',
    'articles/data/articles-game.json',
    ...Array.from({ length: 6 }, (_, index) => 'articles/data/articles-archive-' + (index + 1) + '.json')
  ];
  const entries = sources.flatMap(file => JSON.parse(read(file)).articles);
  const slugs = entries.map(article => article.slug);
  assert.equal(entries.length, 94);
  assert.equal(new Set(slugs).size, 94);
  assert.ok(entries.every(article => article.title && article.description && article.url));
  assert.ok(entries.filter(article => article.archive).length === 54);
});

test('Every archived article URL is present in the XML sitemap', () => {
  const sitemap = read('sitemap.xml');
  const urls = new Set([...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(match => match[1]));
  for (let index = 1; index <= 6; index += 1) {
    const archive = JSON.parse(read('articles/data/articles-archive-' + index + '.json'));
    for (const article of archive.articles) {
      assert.ok(urls.has('https://redlighte.ir' + article.url), 'Missing sitemap URL: ' + article.url);
    }
  }
});


test('Articles branding accents resolve from the account-selected ecosystem theme', () => {
  const home = read('articles/articles.css');
  const shell = read('articles/article-shell.css');
  const detail = read('articles/article.css');
  const engagement = read('articles/engagement.js');
  const worker = read('worker/index.js');
  const sw = read('articles/sw.js');
  assert.ok(home.includes('var(--red'));
  assert.ok(home.includes('var(--accent-rgb'));
  assert.ok(shell.includes('var(--red'));
  assert.ok(shell.includes('var(--accent-rgb'));
  assert.ok(detail.includes('var(--red'));
  assert.ok(detail.includes('var(--accent-rgb'));
  assert.ok(engagement.includes('rgba(var(--accent-rgb'));
  assert.ok(engagement.includes('var(--red2'));
  assert.ok(worker.includes('article.css?v=20261204-accent-1'));
  assert.ok(worker.includes('article-shell.css?v=20261204-accent-1'));
  assert.ok(worker.includes('engagement.js?v=20261204-accent-1'));
  assert.ok(sw.includes('redlighte-articles-v8'));
  assert.ok(sw.includes('articles.css?v=20261204-accent-1'));
});
