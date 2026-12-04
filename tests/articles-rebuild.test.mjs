import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const read = file => fs.readFileSync(file, 'utf8');

test('Articles rebuild homepage exposes editorial feed, topic filters and search', () => {
  const html = read('articles/index.html');
  for (const selector of ['id="filters"', 'id="search"', 'id="featured"', 'id="articles"', 'id="empty"', 'id="latest"', 'class="ra-actionbar"', 'data-quick-action="latest"', 'data-quick-action="search"', 'data-quick-category="ai"']) {
    assert.ok(html.includes(selector), 'Missing homepage hook: ' + selector);
  }
  assert.match(html, /Redlighte Articles/);
  assert.match(html, /articles\.css\?v=20261204-actions/);
  assert.match(html, /articles\.js\?v=20261204-actions/);\n  assert.match(html, /href="\/articles\/library\/"[^>]*aria-label="رفتن به کتابخانه شخصی"/);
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



test('Every article detail page, including the legacy direct-asset route, receives all four engagement actions', () => {
  const worker = read('worker/index.js');
  assert.ok(worker.includes('enhanceArticlePage(withEcosystemTheme(await env.ASSETS.fetch'));
  assert.ok(worker.includes('response=await enhanceArticlePage(response)'));
  const engagement = read('articles/engagement.js');
  for (const selector of ['.rl-like', '.rl-comment-toggle', '.rl-bookmark-toggle', '.rl-engagement-share']) {
    assert.ok(engagement.includes(selector), 'Missing engagement control: ' + selector);
  }
  assert.ok(engagement.includes('navigator.share'));
  assert.ok(engagement.includes('clipboard.writeText'));
  assert.ok(engagement.includes('/bookmark'));
});

test('All registered current and future article detail pages have a real article document and Worker-first delivery', () => {
  const config = JSON.parse(read('wrangler.jsonc'));
  assert.ok(config.assets.run_worker_first.includes('/articles/*'), 'Article paths must pass through the Worker before static asset delivery');
  const sources = [
    'articles/data/articles.json',
    'articles/data/articles-more.json',
    'articles/data/articles-redlighte.json',
    'articles/data/articles-game.json',
    ...Array.from({ length: 6 }, (_, index) => 'articles/data/articles-archive-' + (index + 1) + '.json')
  ];
  const entries = sources.flatMap(file => JSON.parse(read(file)).articles);
  for (const item of entries) {
    const html = read('articles/' + item.slug + '/index.html');
    const hasArticleElement = /<article/i.test(html);
    const hasArticleMain = html.includes('article-page');
    const hasArticleSchema = ['"@type":"Article"','"@type": "Article"','"@type":"NewsArticle"','"@type": "NewsArticle"','"@type":"BlogPosting"','"@type": "BlogPosting"'].some(schema=>html.includes(schema));
    assert.ok(hasArticleElement || hasArticleMain || hasArticleSchema, 'Article body/schema missing for: ' + item.slug);
    assert.ok(html.toLowerCase().includes('</body>'), 'Article document has no closing body: ' + item.slug);
  }
});

test('Engagement controls stay fixed to the viewport bottom and reserve space for article content', () => {
  const source = read('articles/engagement.js');
  assert.ok(source.includes("article.insertAdjacentElement('afterend',mount)"));
  assert.ok(source.includes('.rl-engagement{position:fixed'));
  assert.ok(source.includes('bottom:calc(12px + env(safe-area-inset-bottom,0px))'));
  assert.ok(source.includes('body.rl-has-fixed-engagement{padding-bottom:calc(112px + env(safe-area-inset-bottom,0px))'));
  assert.ok(source.includes("document.body.classList.add('rl-has-fixed-engagement')"));
  assert.doesNotMatch(source, /\.rl-engagement\{position:relative/);
});

test('Articles homepage quick actions filter topics, jump to feed/search and open personal library', () => {
  const html = read('articles/index.html');
  const script = read('articles/articles.js');
  const css = read('articles/articles.css');
  assert.match(html, /class="ra-actionbar"/);
  assert.match(html, /href="\/articles\/library\/"[^>]*aria-label="رفتن به کتابخانه شخصی"/);
  assert.match(script, /data-quick-category/);
  assert.match(script, /data-quick-action/);
  assert.match(script, /scrollIntoView/);
  assert.match(script, /\$\('#search'\)\?\.focus\(\)/);
  assert.match(css, /\.ra-actionbar\{position:sticky/);
});
