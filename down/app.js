(() => {
  const $ = (selector) => document.querySelector(selector);
  const authState = $('#auth-state');
  const authPanel = $('#auth-panel');
  const memberPanel = $('#member-panel');
  const errorPanel = $('#error-panel');
  const statusPanel = $('#status-panel');
  const loginLink = $('#login-link');

  const showError = (message) => {
    errorPanel.textContent = message;
    errorPanel.hidden = false;
  };

  async function boot() {
    loginLink.href = '/account/?next=' + encodeURIComponent('/down/');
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
    } catch {
      authState.textContent = 'خطا در اتصال';
      showError('بررسی وضعیت حساب انجام نشد. اتصال اینترنت را بررسی کن و صفحه را دوباره بارگذاری کن.');
    }
  }

  $('#url-form').addEventListener('submit', (event) => {
    event.preventDefault();
    const input = $('#source-url');
    let parsed;
    try {
      parsed = new URL(input.value.trim());
    } catch {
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
    statusPanel.textContent = 'رابط Downloader و اتصال حساب آماده شده‌اند. موتور استخراج رسانه و صف جهانی هنوز پیاده‌سازی نشده‌اند؛ هیچ دانلودی آغاز نشده است.';
    statusPanel.hidden = false;
  });

  $('#source-url').addEventListener('input', (event) => event.target.setCustomValidity(''));
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('/down/sw.js', { scope: '/down/' }).catch(() => {});
  boot();
})();
