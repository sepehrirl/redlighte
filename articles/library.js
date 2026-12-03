(() => {
  const $ = selector => document.querySelector(selector);
  const app = $('#library-app');
  const loginPrompt = $('#login-prompt');
  const status = $('#library-status');
  const state = { bookmarks: [], history: [], preferences: { followedCategories: [], followedTags: [] } };

  const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, char => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[char]);

  const date = value => {
    if (!value) return '';
    try {
      return new Intl.DateTimeFormat('fa-IR', { year: 'numeric', month: 'short', day: 'numeric' }).format(new Date(value));
    } catch { return ''; }
  };

  const articleUrl = item => item.url || ('/articles/' + encodeURIComponent(item.slug) + '/');

  async function api(path, options = {}) {
    const response = await fetch(path, {
      credentials: 'include',
      cache: 'no-store',
      ...options,
      headers: { ...(options.headers || {}) },
    });
    const data = await response.json().catch(() => ({}));
    if (response.status === 401) {
      showLogin();
      throw new Error('برای استفاده از کتابخانه وارد حساب ردلایت شو.');
    }
    if (!response.ok) throw new Error(data.error || 'ارتباط با کتابخانه انجام نشد.');
    return data;
  }

  function showLogin() {
    app.hidden = true;
    loginPrompt.hidden = false;
  }

  function setStatus(message = '') {
    status.textContent = message;
  }

  function renderBookmarks() {
    $('#bookmark-count').textContent = state.bookmarks.length.toLocaleString('fa-IR');
    $('#bookmark-empty').hidden = state.bookmarks.length > 0;
    $('#bookmark-list').innerHTML = state.bookmarks.map(item =>
      '<article class="article-card">' +
        '<span class="article-icon">☆</span>' +
        '<div class="article-info">' +
          '<h3><a href="' + escapeHtml(articleUrl(item)) + '">' + escapeHtml(item.title || item.slug) + '</a></h3>' +
          '<p>' + escapeHtml(item.description || 'برای مطالعه دوباره ذخیره شده است.') + '</p>' +
          '<div class="article-meta"><span>' + escapeHtml(item.category || 'مقاله') + '</span><span>ذخیره‌شده در ' + escapeHtml(date(item.createdAt)) + '</span></div>' +
        '</div>' +
        '<button class="remove-button" type="button" data-remove-bookmark="' + escapeHtml(item.slug) + '">حذف</button>' +
      '</article>'
    ).join('');
  }

  function renderHistory() {
    $('#history-count').textContent = state.history.length.toLocaleString('fa-IR');
    $('#history-empty').hidden = state.history.length > 0;
    $('#history-list').innerHTML = state.history.map(item => {
      const progress = Math.max(0, Math.min(100, Number(item.progressPercent) || 0));
      return '<article class="article-card">' +
        '<span class="article-icon">◷</span>' +
        '<div class="article-info">' +
          '<h3><a href="' + escapeHtml(articleUrl(item)) + '">' + escapeHtml(item.title || item.slug) + '</a></h3>' +
          '<p>' + escapeHtml(item.description || 'ادامه مطالعه مقاله') + '</p>' +
          '<div class="article-meta"><span>' + escapeHtml(progress) + '٪ مطالعه</span><span>' + escapeHtml(date(item.lastOpenedAt)) + '</span></div>' +
          '<div class="progress-track"><div class="progress-fill" style="width:' + progress + '%"></div></div>' +
        '</div>' +
      '</article>';
    }).join('');
  }

  function renderPreferences() {
    const selected = new Set(state.preferences.followedCategories || []);
    document.querySelectorAll('input[name="category"]').forEach(input => {
      input.checked = selected.has(input.value);
    });
    $('#tags-input').value = (state.preferences.followedTags || []).join('، ');
  }

  async function loadBookmarks() {
    const data = await api('/api/articles/me/bookmarks');
    state.bookmarks = Array.isArray(data.data) ? data.data : [];
    renderBookmarks();
  }

  async function loadHistory() {
    const data = await api('/api/articles/me/history');
    state.history = Array.isArray(data.data) ? data.data : [];
    renderHistory();
  }

  async function loadPreferences() {
    state.preferences = await api('/api/articles/me/preferences');
    renderPreferences();
  }

  async function initialize() {
    try {
      const auth = await api('/api/auth/me');
      if (!auth.authenticated) return showLogin();
      app.hidden = false;
      await Promise.all([loadBookmarks(), loadHistory(), loadPreferences()]);
      setStatus('');
    } catch (error) {
      if (!loginPrompt.hidden) return;
      setStatus(error.message);
    }
  }

  document.querySelectorAll('[data-tab]').forEach(button => {
    button.addEventListener('click', () => {
      const selected = button.dataset.tab;
      document.querySelectorAll('[data-tab]').forEach(item => {
        const active = item === button;
        item.classList.toggle('active', active);
        item.setAttribute('aria-selected', String(active));
      });
      document.querySelectorAll('[data-panel]').forEach(panel => {
        panel.hidden = panel.dataset.panel !== selected;
      });
      setStatus('');
    });
  });

  $('#bookmark-list').addEventListener('click', async event => {
    const button = event.target.closest('[data-remove-bookmark]');
    if (!button) return;
    button.disabled = true;
    try {
      await api('/api/articles/' + encodeURIComponent(button.dataset.removeBookmark) + '/bookmark', { method: 'DELETE' });
      state.bookmarks = state.bookmarks.filter(item => item.slug !== button.dataset.removeBookmark);
      renderBookmarks();
      setStatus('مقاله از ذخیره‌شده‌ها حذف شد.');
    } catch (error) {
      setStatus(error.message);
      button.disabled = false;
    }
  });

  $('#preferences-form').addEventListener('submit', async event => {
    event.preventDefault();
    const button = event.currentTarget.querySelector('button[type="submit"]');
    const followedCategories = [...document.querySelectorAll('input[name="category"]:checked')].map(input => input.value);
    const followedTags = $('#tags-input').value.split(/[,،\n]/).map(value => value.trim()).filter(Boolean);
    button.disabled = true;
    $('#preferences-status').textContent = 'در حال ذخیره...';
    try {
      state.preferences = await api('/api/articles/me/preferences', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ followedCategories, followedTags }),
      });
      renderPreferences();
      $('#preferences-status').textContent = 'علایقت ذخیره شد.';
    } catch (error) {
      $('#preferences-status').textContent = error.message;
    } finally {
      button.disabled = false;
    }
  });

  initialize();
})();
