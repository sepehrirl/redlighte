import test from 'node:test';
import assert from 'node:assert/strict';
import { parseFeed, renderMarkdown, countWords, validateDraft, isRestrictedTopic, registryHasSlug } from './articles-autopublisher.js';

test('RSS and Atom parser accepts only valid HTTPS links from the configured publisher', () => {
  const xml = `<?xml version="1.0"?><rss><channel>
    <item><title>AI platform update</title><link>https://news.example.com/story-1</link><description><![CDATA[<p>Important update</p>]]></description><pubDate>Sun, 06 Dec 2026 10:00:00 GMT</pubDate></item>
    <item><title>Off-domain redirect</title><link>https://bad.example.net/story</link><description>Ignore</description><pubDate>Sun, 06 Dec 2026 10:00:00 GMT</pubDate></item>
  </channel></rss>`;
  const items = parseFeed(xml, { name: 'Example News', host: 'example.com' });
  assert.equal(items.length, 1);
  assert.equal(items[0].url, 'https://news.example.com/story-1');
  assert.equal(items[0].description, 'Important update');
});

test('Generated Markdown is rendered with escaped HTML and validated source citations', () => {
  const html = renderMarkdown('## تیتر\n\nمتن <script>alert(1)</script> **مهم** [S1]', [
    { url: 'https://example.com/story', name: 'Example' }
  ]);
  assert.match(html, /<h2>تیتر<\/h2>/);
  assert.ok(!html.includes('<script>'));
  assert.match(html, /&lt;script&gt;/);
  assert.match(html, /href="https:\/\/example.com\/story"/);
});

test('Publisher rejects short or uncited articles and accepts a sufficiently detailed Persian draft', () => {
  const longText = Array.from({ length: 1100 }, () => 'واژه').join(' ');
  const draft = {
    title: 'تحلیل جامع یک تحول مهم در دنیای فناوری',
    description: 'این توضیح به اندازه کافی طولانی است تا موضوع مقاله را روشن کند و زمینه و اهمیت آن را برای مخاطبان فارسی زبان توضیح دهد.',
    slug: 'major-technology-development',
    category: 'technology',
    tags: ['فناوری', 'تحلیل', 'هوش مصنوعی'],
    body_markdown: '## مقدمه\n\n[S1] ' + longText + '\n\n### بررسی بیشتر\n\n[S2]'
  };
  assert.equal(countWords(draft.body_markdown) >= 1000, true);
  assert.equal(validateDraft(draft, 2), '');
  assert.match(validateDraft({ ...draft, body_markdown: '## کوتاه' }, 2), /length/);
  assert.match(validateDraft({ ...draft, body_markdown: '## متن\n\n' + longText }, 2), /citations/);
});

test('Publisher excludes restricted topic areas from source selection and final drafts', () => {
  assert.equal(isRestrictedTopic('A new AI assistant model was announced'), false);
  assert.equal(isRestrictedTopic('A report about missile technology'), true);
  assert.equal(isRestrictedTopic('خبر تازه درباره هوش مصنوعی'), false);
  assert.equal(isRestrictedTopic('گزارش درباره سلاح'), true);
  const longText = Array.from({ length: 1100 }, () => 'واژه').join(' ');
  const draft = {
    title: 'تحلیل جامع یک تحول مهم در دنیای فناوری',
    description: 'این توضیح به اندازه کافی طولانی است تا موضوع مقاله را روشن کند و زمینه و اهمیت آن را برای مخاطبان فارسی زبان توضیح دهد.',
    slug: 'major-technology-development',
    category: 'technology',
    tags: ['فناوری', 'تحلیل', 'هوش مصنوعی'],
    body_markdown: '## مقدمه\\n\\n[S1] ' + longText + '\\n\\n### بررسی بیشتر\\n\\n[S2]'
  };
  assert.match(validateDraft({ ...draft, title: 'تحلیل جامع درباره سلاح و فناوری‌های مرتبط' }, 2), /restricted/);
});

test('Publisher checks static archives before reserving a generated slug', () => {
  const registries = [
    [{ slug: 'existing-static-story' }],
    [{ id: 'legacy-story' }]
  ];
  assert.equal(registryHasSlug(registries, 'existing-static-story'), true);
  assert.equal(registryHasSlug(registries, 'legacy-story'), true);
  assert.equal(registryHasSlug(registries, 'new-unique-story'), false);
});
