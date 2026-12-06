(() => {
  const $ = (selector) => document.querySelector(selector);
  const authState = $('#auth-state');
  const authPanel = $('#auth-panel');
  const memberPanel = $('#member-panel');
  const errorPanel = $('#error-panel');
  const statusPanel = $('#status-panel');
  const resultsPanel = $('#results-panel');
  const historyPanel = $('#history-panel');
  const mediaList = $('#media-list');
  const loginLink = $('#login-link');
  let activeJobId = '';
  let pollTimer = null;

  const showError = (message) => {
    errorPanel.textContent = message;
    errorPanel.hidden = false;
  };
  const showStatus = (message) => {
    statusPanel.textContent = message;
    statusPanel.hidden = !message;
  };
  const api = async (path, options = {}) => {
    const response = await fetch(path, {
      credentials: 'include',
      cache: 'no-store',
      ...options,
      headers: { Accept: 'application/json', ...(options.headers || {}) }
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || 'درخواست انجام نشد.');
    return data;
  };
  const node = (tag, className, text) => {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (text !== undefined) element.textContent = text;
    return element;
  };
  const statusText = (status) => ({
    queued: 'در صف انتظار',
    downloading: 'در حال انتقال',
    completed: 'تکمیل‌شده',
    failed: 'ناموفق',
    cancelled: 'لغوشده'
  }[status] || status);

  async function boot() {
    loginLink.href = '/account/?next=' + encodeURIComponent('/down/');
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/down/sw.js', { scope: '/down/' }).catch(() => {});
    }
    try {
      const response = await fetch('/api/auth/me', {
        method: 'GET',
        credentials: 'include',
        cache: 'no-store',
        headers: { Accept: 'application/json' }
      });
      if (!response.ok) throw new Error('AUTH_CHECK_FAILED');
      const data = await response.json();
      if (!data.authenticated || !data.user) {
        authState.textContent = 'ورود لازم است';
        authPanel.hidden = false;
        return;
      }
      authState.textContent = 'حساب متصل';
      $('#user-name').textContent = data.user.name || data.user.username || '';
      memberPanel.hidden = false;
      $('#inspect-button').disabled = false;
      await refreshHistory();
    } catch {
      authState.textContent = 'خطا در اتصال';
      showError('بررسی حساب انجام نشد. اتصال اینترنت را بررسی کن و صفحه را دوباره بارگذاری کن.');
    }
  }

  $('#url-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    errorPanel.hidden = true;
    const input = $('#source-url');
    let parsed;
    try { parsed = new URL(input.value.trim()); }
    catch {
      input.setCustomValidity('یک آدرس معتبر وارد کن.');
      input.reportValidity();
      return;
    }
    input.setCustomValidity('');
    if (!['http:', 'https:'].includes(parsed.protocol)) {
      input.setCustomValidity('فقط نشانی‌های HTTP و HTTPS پشتیبانی می‌شوند.');
      input.reportValidity();
      return;
    }

    const submit = $('#inspect-button');
    submit.disabled = true;
    submit.textContent = 'در حال بررسی…';
    resultsPanel.hidden = true;
    showStatus('در حال بررسی صفحه و پیدا کردن رسانه‌های قابل‌دسترسی…');
    try {
      const data = await api('/api/downloader/jobs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: parsed.href })
      });
      activeJobId = data.job.id;
      resultsPanel.hidden = false;
      showStatus('رسانه‌ها پیدا شدند و وارد صف مشترک شدند.');
      await refreshJob();
      startPolling();
    } catch (error) {
      showError(error.message);
      showStatus('');
    } finally {
      submit.disabled = false;
      submit.textContent = 'بررسی لینک';
    }
  });

  async function refreshJob() {
    if (!activeJobId) return;
    const data = await api('/api/downloader/jobs/' + encodeURIComponent(activeJobId));
    const job = data.job;
    $('#job-state').textContent = statusText(job.status);
    const queueStatus = $('#queue-status');
    if (job.status === 'queued') {
      queueStatus.textContent = data.position === 1 && !data.active
        ? 'نوبت دانلود رسیده؛ می‌تونی یکی از رسانه‌ها رو دریافت کنی.'
        : 'جایگاه شما در صف: ' + data.position + ' · دانلودها به ترتیب ورود انجام می‌شن.';
    } else if (job.status === 'downloading') {
      queueStatus.textContent = 'انتقال این کار در حال انجامه. تا پایان انتقال، دانلود دیگری شروع نمی‌شه.';
    } else {
      queueStatus.textContent = 'وضعیت این درخواست: ' + statusText(job.status);
    }
    mediaList.replaceChildren();
    job.media.forEach((media, index) => {
      const card = node('article', 'media-card');
      const heading = node('div', 'media-card-heading');
      heading.append(node('span', 'media-kind', media.type === 'video' ? '▶ ویدیو' : '▣ تصویر'));
      heading.append(node('strong', '', media.title || (media.type === 'video' ? 'ویدیو' : 'تصویر')));
      card.append(heading);
      const details = [];
      if (media.quality) details.push('کیفیت منبع: ' + media.quality);
      if (media.width && media.height) details.push(media.width + ' × ' + media.height);
      if (details.length) card.append(node('p', 'media-details', details.join(' · ')));
      const canStart = job.status === 'queued' && data.position === 1 && !data.active;
      if (canStart) {
        const link = node('a', 'primary-button media-download', 'دانلود از صف ↓');
        link.href = '/api/downloader/jobs/' + encodeURIComponent(job.id) + '/stream?media=' + index;
        link.target = '_blank';
        link.rel = 'noopener';
        card.append(link);
      } else {
        card.append(node('button', 'primary-button media-download', job.status === 'queued' ? 'منتظر نوبت…' : statusText(job.status)));
        card.lastElementChild.disabled = true;
      }
      mediaList.append(card);
    });
    if (job.status === 'queued') {
      const cancel = node('button', 'text-button cancel-job', 'لغو درخواست');
      cancel.type = 'button';
      cancel.addEventListener('click', async () => {
        cancel.disabled = true;
        try {
          await api('/api/downloader/jobs/' + encodeURIComponent(job.id) + '/cancel', { method: 'POST' });
          await refreshJob();
          await refreshHistory();
        } catch (error) { showError(error.message); cancel.disabled = false; }
      });
      mediaList.append(cancel);
    }
    if (['completed', 'failed', 'cancelled'].includes(job.status)) {
      stopPolling();
      await refreshHistory();
    }
  }

  function startPolling() {
    stopPolling();
    pollTimer = window.setInterval(() => {
      refreshJob().catch(error => showError(error.message));
    }, 5000);
  }
  function stopPolling() {
    if (pollTimer) window.clearInterval(pollTimer);
    pollTimer = null;
  }

  async function refreshHistory() {
    try {
      const data = await api('/api/downloader/history');
      const list = $('#history-list');
      list.replaceChildren();
      historyPanel.hidden = false;
      if (!data.history.length) {
        list.append(node('p', 'field-hint', 'هنوز دانلودی در تاریخچه ثبت نشده.'));
        return;
      }
      data.history.forEach(item => {
        const row = node('div', 'history-row');
        const info = node('div', 'history-info');
        info.append(node('strong', '', item.sourceUrl));
        info.append(node('small', '', new Date(item.finishedAt || item.createdAt).toLocaleString('fa-IR')));
        row.append(info);
        row.append(node('span', 'history-status', statusText(item.status)));
        list.append(row);
      });
    } catch (error) {
      if (error.message !== 'برای استفاده از دانلودر اول وارد حساب ردلایت شو.') showError(error.message);
    }
  }

  $('#source-url').addEventListener('input', (event) => event.target.setCustomValidity(''));
  $('#refresh-history').addEventListener('click', () => refreshHistory());
  boot();
})();