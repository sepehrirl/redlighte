import { FEED_URLS, escapeHtml, formatFaDate, loadFeeds, searchArticles } from './feed-core.mjs';

let allArticles = [];
let category = 'all';

const $ = selector => document.querySelector(selector);
const searchInput = $('#search');
const featured = $('#featured');
const articlesGrid = $('#articles');
const emptyState = $('#empty');
const feedStatus = $('#feed-status');
const filters = $('#filters');

function categoryName(value) {
  return ({ ai: 'هوش مصنوعی', technology: 'تکنولوژی', tutorials: 'آموزش‌ها', redlighte: 'ردلایت', game: 'گیمینگ' })[value] || value;
}

function render() {
  if (!searchInput || !featured || !articlesGrid || !emptyState) return;
  const query = searchInput.value.trim();
  const list = searchArticles(allArticles, query, category);

  if (list.length && !query) {
    const article = list[0];
    featured.innerHTML = \`
      <a class="featured-card fade" href="${escapeHtml(article.url)}">
        <div class="featured-visual"><span class="featured-kicker">🔥 داغ‌ترین مقاله</span></div>
        <div class="featured-copy">
          <p class="eyebrow">${escapeHtml(categoryName(article.category))} · ${escapeHtml(formatFaDate(article.publishedAt))}</p>
          <h3>${escapeHtml(article.title)}</h3>
          <p>${escapeHtml(article.description)}</p>
          <div class="featured-meta"><span>${escapeHtml(article.readingTime)} دقیقه مطالعه</span><span class="featured-read">مطالعه مقاله ←</span></div>
        </div>
      </a>\`;
  } else {
    featured.innerHTML = '';
  }

  emptyState.hidden = list.length > 0 || allArticles.length === 0;
  emptyState.textContent = 'مقاله‌ای مطابق جستجوی شما پیدا نشد.';
  articlesGrid.innerHTML = list.map((article, index) => \`
    <a class="card fade" style="animation-delay:${Math.min(index * 45, 300)}ms" href="${escapeHtml(article.url)}">
      <div class="card-top"><span class="category">${escapeHtml(categoryName(article.category))}</span></div>
      <h3>${escapeHtml(article.title)}</h3>
      <p>${escapeHtml(article.description)}</p>
      <div class="meta"><span>${escapeHtml(article.readingTime)} دقیقه مطالعه</span><span>${escapeHtml(formatFaDate(article.publishedAt))}</span></div>
    </a>\`).join('');
}

function showFeedStatus(message) {
  if (!feedStatus) return;
  feedStatus.textContent = message;
  feedStatus.hidden = !message;
}

async function initializeFeed() {
  showFeedStatus('در حال دریافت مقاله‌ها...');
  try {
    const result = await loadFeeds(FEED_URLS);
    allArticles = result.articles;

    if (!result.loadedSources) {
      showFeedStatus('بارگذاری مقاله‌ها با مشکل مواجه شد. لطفاً کمی بعد دوباره تلاش کن.');
      emptyState && (emptyState.hidden = true);
      return;
    }
    if (!allArticles.length) {
      showFeedStatus('فعلاً مقاله منتشرشده‌ای برای نمایش پیدا نشد.');
      emptyState && (emptyState.hidden = true);
      return;
    }

    showFeedStatus(result.failedSources > 0
      ? 'بخشی از فیدها در دسترس نیستند؛ مقاله‌های دریافت‌شده نمایش داده می‌شوند.'
      : '');
    render();
  } catch {
    showFeedStatus('بارگذاری مقاله‌ها با مشکل مواجه شد. لطفاً کمی بعد دوباره تلاش کن.');
    if (emptyState) emptyState.hidden = true;
  }
}

filters?.addEventListener('click', event => {
  const button = event.target.closest('button[data-category]');
  if (!button) return;
  category = button.dataset.category || 'all';
  filters.querySelectorAll('button[data-category]').forEach(item => {
    item.classList.toggle('active', item === button);
    item.setAttribute('aria-pressed', String(item === button));
  });
  render();
});

searchInput?.addEventListener('input', render);
document.addEventListener('keydown', event => {
  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
    event.preventDefault();
    searchInput?.focus();
  }
});

initializeFeed();
