(() => {
  const $ = (selector) => document.querySelector(selector);
  const authState = $('#auth-state');
  const authPanel = $('#auth-panel');
  const memberPanel = $('#member-panel');
  const errorPanel = $('#error-panel');
  const statusPanel = $('#status-panel');
  const loginLink = $('#login-link');
  const mediaPanel = $('#media-panel');
  const jobsPanel = $('#jobs-panel');
  const jobs = new Map();
  let pollHandle = null;

  const showError = (message) => {
    errorPanel.textContent = message;
    errorPanel.hidden = false;
  };
  const showStatus = (message) => {
    statusPanel.textContent = message;
    statusPanel.hidden = false;
  };
  async function api(path, options = {}) {
    const response = await fetch(path, {
      credentials: 'include',
      cache: 'no-store',
      ...options,
      headers: { Accept: 'application/json', ...(options.headers || {}) }
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || 'درخواست انجام نشد.');
    return data;
  }
  function renderMedia(items) {
    const list = $('#media-list');
    list.replaceChildren();
    mediaPanel.hidden = false;
    $('#media-count').textContent = items.length + ' مورد';
    for (const item of items) {
      const card = document.createElement('article');
      card.className = 'feature-card media-card';
      const title = document.createElement('b');
      title.textContent = item.qualityLabel ? 'ویدیو · ' + item.qualityLabel : (item.kind === 'image' ? 'تصویر' : 'ویدیو');
      const url = document.createElement('small');
      url.textContent = item.url;
      url.dir = 'ltr';
      url.className = 'media-url';
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'primary-button';
      button.textContent = item.downloadable === false ? 'هنوز قابل دانلود نیست' : 'افزودن به صف دانلود';
      button.disabled = item.downloadable === false;
      const details = item.hls?.container === 'mpegts'
        ? document.createElement('small')
        : null;
      if (details) {
        const minutes = Math.floor((item.hls.duration || 0) / 60);
        const seconds = Math.round((item.hls.duration || 0) % 60);
        details.textContent = `استریم ساده · ${item.hls.segments} قطعه · ${minutes}:${String(seconds).padStart(2, '0')}`;
        details.className = 'media-url';
      }
      if (item.reason) {
        const note = document.createElement('small');
        note.textContent = item.reason;
        note.className = 'media-url';
        card.append(title, url, note, button);
      } else {
        card.append(title, url);
        if (details) card.append(details);
        card.append(button);
      }
      button.addEventListener('click', async () => {
        button.disabled = true;
        try {
          const result = await api('/api/downloader/jobs', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ mediaUrl: item.url, kind: item.kind })
          });
          jobs.set(result.job.id, result.job);
          renderJobs();
          startPolling();
          showStatus('درخواست دانلود با موفقیت به صف جهانی اضافه شد.');
        } catch (error) {
          showError(error.message);
          button.disabled = false;
        }
      });
      if (!card.contains(button)) card.append(title, url, button);
      list.append(card);
    }
  }
  function renderJobs(queue = null) {
    const list = $('#jobs-list');
    list.replaceChildren();
    jobsPanel.hidden = jobs.size === 0;
    if (!jobs.size) return;
    const queued = queue?.jobs || [];
    $('#queue-count').textContent = queue ? queue.queuedCount + ' در صف' : 'در حال بروزرسانی';
    for (const job of jobs.values()) {
      const row = document.createElement('article');
      row.className = 'feature-card job-card';
      const title = document.createElement('b');
      title.textContent = job.filename || (job.kind === 'image' ? 'تصویر' : 'ویدیو');
      const status = document.createElement('small');
      const current = queued.find(item => item.id === job.id);
      const position = current?.position;
      const labels = {
        queued: position ? 'در صف · نوبت ' + position : 'در صف انتظار',
        downloading: 'در حال انتقال…',
        completed: 'دانلود تکمیل شد',
        cancelled: 'لغو شده',
        interrupted: 'انتقال قطع شد',
        expired: 'مهلت انتظار تمام شد'
      };
      status.textContent = labels[job.status] || job.status;
      const actions = document.createElement('div');
      actions.className = 'job-actions';
      if (job.status === 'queued') {
        const canDownload = !queue?.active && queue?.nextJobId === job.id;
        const link = document.createElement('a');
        link.className = 'primary-button';
        link.textContent = canDownload ? 'شروع دانلود' : 'منتظر نوبت';
        link.href = canDownload ? '/api/downloader/jobs/' + job.id + '/download' : '#';
        link.setAttribute('aria-disabled', String(!canDownload));
        if (!canDownload) link.addEventListener('click', event => event.preventDefault());
        actions.append(link);
        const cancel = document.createElement('button');
        cancel.type = 'button';
        cancel.className = 'back-link';
        cancel.textContent = 'لغو';
        cancel.addEventListener('click', async () => {
          cancel.disabled = true;
          try {
            const result = await api('/api/downloader/jobs/' + job.id + '/cancel', { method: 'POST' });
            jobs.set(job.id, result.job);
            renderJobs(queue);
          } catch (error) { showError(error.message); cancel.disabled = false; }
        });
        actions.append(cancel);
      }
      row.append(title, status, actions);
      list.append(row);
    }
  }
  async function refreshJobs() {
    if (!jobs.size) return;
    const queue = await api('/api/downloader/queue');
    jobs.clear();
    for (const job of (queue.jobs || [])) jobs.set(job.id, job);
    renderJobs(queue);
    if ([...jobs.values()].every(job => ['completed', 'cancelled', 'interrupted'].includes(job.status))) {
      clearInterval(pollHandle);
      pollHandle = null;
    }
  }
  function startPolling() {
    if (pollHandle) return;
    refreshJobs().catch(error => showError(error.message));
    pollHandle = setInterval(() => refreshJobs().catch(error => showError(error.message)), 10000);
  }
  async function boot() {
    loginLink.href = '/account/?next=' + encodeURIComponent('/down/');
    try {
      const data = await api('/api/auth/me');
      if (!data.authenticated || !data.user) {
        authState.textContent = 'ورود لازم است';
        authPanel.hidden = false;
        return;
      }
      authState.textContent = 'حساب متصل';
      $('#user-name').textContent = data.user.name || data.user.username || '';
      memberPanel.hidden = false;
      $('#inspect-button').disabled = false;
      const history = await api('/api/downloader/queue');
      for (const job of (history.jobs || [])) jobs.set(job.id, job);
      if (jobs.size) { renderJobs(history); startPolling(); }
    } catch {
      authState.textContent = 'خطا در اتصال';
      showError('بررسی وضعیت حساب انجام نشد. اتصال اینترنت را بررسی کن و صفحه را دوباره بارگذاری کن.');
    }
  }

  $('#url-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    errorPanel.hidden = true;
    const input = $('#source-url');
    const sourceUrl = input.value.trim();
    let parsed;
    try { parsed = new URL(sourceUrl); } catch {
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
    const button = $('#inspect-button');
    button.disabled = true;
    button.textContent = 'در حال بررسی…';
    try {
      const result = await api('/api/downloader/inspect', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: parsed.href })
      });
      renderMedia(result.media || []);
      showStatus((result.media || []).length + ' رسانه قابل‌دسترسی پیدا شد.');
    } catch (error) {
      showError(error.message);
    } finally {
      button.disabled = false;
      button.textContent = 'بررسی لینک';
    }
  });

  $('#source-url').addEventListener('input', (event) => event.target.setCustomValidity(''));
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('/down/sw.js', { scope: '/down/' }).catch(() => {});
  boot();
})();