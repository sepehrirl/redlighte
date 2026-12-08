(() => {
  const $ = selector => document.querySelector(selector);
  const state = { sending: false, authenticated: false };
  const form = $('#butyComposer');
  const input = $('#butyInput');
  const messages = $('#butyMessages');
  const sendButton = $('#butySendButton');
  const count = $('#butyCharCount');
  const chatCard = $('#butyChatCard');
  const loginNotice = $('#butyLoginNotice');
  const sessionState = $('#butySessionState');
  const toast = $('#butyToast');

  function showToast(message) {
    toast.textContent = message;
    toast.classList.add('is-visible');
    clearTimeout(showToast.timeout);
    showToast.timeout = setTimeout(() => toast.classList.remove('is-visible'), 2800);
  }

  function appendMessage(role, text) {
    const article = document.createElement('article');
    article.className = 'buty-message ' + (role === 'user' ? 'buty-message-user' : 'buty-message-ai');
    const label = document.createElement('span');
    label.className = 'buty-message-label';
    label.textContent = role === 'user' ? 'YOU' : 'BUTY';
    const paragraph = document.createElement('p');
    paragraph.textContent = text;
    article.append(label, paragraph);
    messages.append(article);
    messages.scrollTop = messages.scrollHeight;
    return article;
  }

  function setSending(value) {
    state.sending = value;
    sendButton.disabled = value;
    sendButton.textContent = value ? '…' : '↑';
    sendButton.setAttribute('aria-label', value ? 'در حال ارسال' : 'ارسال پیام');
  }

  async function checkSession() {
    try {
      const response = await fetch('/api/auth/me', { method: 'GET', credentials: 'include', cache: 'no-store' });
      if (!response.ok) throw new Error('SESSION_CHECK_FAILED');
      const data = await response.json();
      state.authenticated = data?.authenticated === true;
    } catch {
      state.authenticated = false;
    }
    sessionState.textContent = state.authenticated ? 'حساب Redlighte متصل است' : 'ورود لازم است';
    chatCard.hidden = !state.authenticated;
    loginNotice.hidden = state.authenticated;
  }

  async function sendMessage(value) {
    const message = String(value || '').trim();
    if (!message || state.sending || !state.authenticated) return;
    appendMessage('user', message);
    input.value = '';
    count.textContent = '۰ / ۶۰۰۰';
    setSending(true);
    const pending = appendMessage('assistant', 'دارم به پرسشت فکر می‌کنم…');
    pending.classList.add('buty-message-pending');
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 90000);
    try {
      const response = await fetch('/api/buty/chat', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message }),
        signal: controller.signal
      });
      const payload = await response.json().catch(() => ({}));
      if (response.status === 401) {
        pending.remove();
        state.authenticated = false;
        await checkSession();
        showToast('نشستت منقضی شده؛ دوباره وارد حساب شو.');
        return;
      }
      if (!response.ok) throw new Error(payload?.error || 'ارسال پیام انجام نشد.');
      pending.querySelector('p').textContent = payload.message || 'پاسخی دریافت نشد.';
      pending.classList.remove('buty-message-pending');
    } catch (error) {
      pending.querySelector('p').textContent = error?.name === 'AbortError'
        ? 'زمان پاسخ‌گویی تمام شد. می‌تونی دوباره تلاش کنی.'
        : (error.message || 'ارتباط با BUTY برقرار نشد. دوباره تلاش کن.');
      pending.classList.remove('buty-message-pending');
      pending.classList.add('buty-message-error');
    } finally {
      clearTimeout(timeout);
      setSending(false);
      input.focus();
    }
  }

  form.addEventListener('submit', event => {
    event.preventDefault();
    sendMessage(input.value);
  });
  input.addEventListener('input', () => {
    count.textContent = input.value.length.toLocaleString('fa-IR') + ' / ۶۰۰۰';
    input.style.height = 'auto';
    input.style.height = Math.min(input.scrollHeight, 150) + 'px';
  });
  document.querySelectorAll('[data-prompt]').forEach(button => {
    button.addEventListener('click', () => {
      input.value = button.dataset.prompt || '';
      input.dispatchEvent(new Event('input'));
      input.focus();
    });
  });

  checkSession();
})();
