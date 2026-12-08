(() => {
  const $ = selector => document.querySelector(selector);
  const WELCOME = 'سلام! ✨ دوست داری درباره‌ی آرایش، طراحی ناخن، مو یا مراقبت عمومی زیبایی صحبت کنیم؟ هرچی توی ذهنته بپرس.';
  const STUDIOS = {
    general: {
      title: 'راهنمای عمومی BUTY',
      description: 'سؤالت را بنویس تا با هم گزینه‌های مناسب را بررسی کنیم.',
      label: 'چه چیزی مدنظرت است؟',
      placeholder: 'مثلاً برای یک موقعیت خاص ایده می‌خوام…',
      prompt: 'در حالت عمومی BUTY راهنمایی‌ام کن.'
    },
    makeup: {
      title: 'استودیو آرایش',
      description: 'برای انتخاب ایده، ترکیب رنگ و ترتیب استفاده از محصولات کمکت می‌کنم.',
      label: 'موقعیت، رنگ یا محصولاتی که در نظر داری چیست؟',
      placeholder: 'مثلاً آرایش ساده برای مهمانی با رنگ‌های یاسی…',
      prompt: 'در استودیوی آرایش BUTY چند پیشنهاد کاربردی و قابل اجرا ارائه بده.'
    },
    nails: {
      title: 'استودیو طراحی ناخن',
      description: 'ایده‌های طراحی، پالت رنگ و نکته‌های عمومی مراقبت ناخن.',
      label: 'چه رنگ، طرح یا مناسبتی دوست داری؟',
      placeholder: 'مثلاً طرح مینیمال با رنگ‌های شیری و یاسی…',
      prompt: 'در استودیوی ناخن BUTY چند ایده طراحی و ترکیب رنگ پیشنهاد بده.'
    },
    skin: {
      title: 'استودیوی مراقبت عمومی پوست',
      description: 'راهنمایی آموزشی و ملایم؛ بدون تشخیص بیماری یا تجویز درمان.',
      label: 'درباره روتین یا محصولات چه چیزی می‌خواهی بدانی؟',
      placeholder: 'مثلاً ترتیب استفاده از شوینده و مرطوب‌کننده…',
      prompt: 'در استودیوی مراقبت عمومی پوست BUTY یک راهنمای ساده و ملایم ارائه بده. تشخیص یا تجویز پزشکی نکن.'
    },
    hair: {
      title: 'استودیو مو',
      description: 'ایده‌های حالت‌دهی و مراقبت عمومی متناسب با ترجیحاتت.',
      label: 'چه مدل، بافت یا سبک مویی مدنظرت است؟',
      placeholder: 'مثلاً مدل ساده برای موهای موج‌دار…',
      prompt: 'در استودیوی مو BUTY ایده‌های حالت‌دهی و مراقبت عمومی پیشنهاد بده.'
    },
    style: {
      title: 'استودیو استایل و رنگ',
      description: 'ترکیب رنگ لباس و اکسسوری بر اساس سلیقه، موقعیت و چیزهایی که در کمدت داری.',
      label: 'چه رنگ، موقعیت یا لباس‌هایی را در نظر داری؟',
      placeholder: 'مثلاً ترکیب رنگ برای یک دورهمی دوستانه…',
      prompt: 'در استودیوی استایل BUTY چند ترکیب رنگ و ایده پوشش متناسب با ترجیحات من پیشنهاد بده. درباره اندام یا سایز قضاوت نکن.'
    },
    fragrance: {
      title: 'استودیو رایحه',
      description: 'خانواده‌های بویایی و نت‌های عطر را ساده بشناس و سلیقه رایحه‌ات را پیدا کن.',
      label: 'چه رایحه یا فضایی را دوست داری؟',
      placeholder: 'مثلاً رایحه خنک و مرکباتی برای روز…',
      prompt: 'در استودیوی رایحه BUTY خانواده‌های بویایی و نت‌های رایحه را توضیح بده و گزینه‌ها را بدون فشار برای خرید مقایسه کن.'
    }
  };

  const state = { sending: false, authenticated: false, mode: 'general', conversation: [] };
  const form = $('#butyComposer');
  const input = $('#butyInput');
  const messages = $('#butyMessages');
  const sendButton = $('#butySendButton');
  const count = $('#butyCharCount');
  const chatCard = $('#butyChatCard');
  const loginNotice = $('#butyLoginNotice');
  const sessionState = $('#butySessionState');
  const toast = $('#butyToast');
  const studioPanel = $('#butyStudioPanel');
  const studioForm = $('#butyStudioForm');
  const studioDetails = $('#butyStudioDetails');
  const studioTitle = $('#butyStudioTitle');
  const studioDescription = $('#butyStudioDescription');
  const studioDetailsLabel = $('#butyStudioDetailsLabel');
  const chatTitle = $('#buty-chat-title');
  const chatMode = $('#butyChatMode');
  const newChatButton = $('#butyNewChat');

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

  function addMessageActions(article, options = {}) {
    article.querySelector('.buty-message-actions')?.remove();
    const actions = document.createElement('div');
    actions.className = 'buty-message-actions';
    if (options.copy) {
      const copy = document.createElement('button');
      copy.type = 'button';
      copy.textContent = 'کپی پاسخ';
      copy.setAttribute('aria-label', 'کپی متن پاسخ');
      copy.addEventListener('click', async () => {
        try {
          await navigator.clipboard.writeText(article.querySelector('p').textContent);
          showToast('پاسخ کپی شد.');
        } catch {
          showToast('کپی در این مرورگر در دسترس نیست.');
        }
      });
      actions.append(copy);
    }
    if (typeof options.retry === 'function') {
      const retry = document.createElement('button');
      retry.type = 'button';
      retry.textContent = 'تلاش دوباره';
      retry.addEventListener('click', options.retry);
      actions.append(retry);
    }
    if (actions.childElementCount) article.append(actions);
  }

  function setSending(value) {
    state.sending = value;
    sendButton.disabled = value;
    sendButton.textContent = value ? '…' : '↑';
    sendButton.setAttribute('aria-label', value ? 'در حال ارسال' : 'ارسال پیام');
    if (newChatButton) newChatButton.disabled = value;
    if (studioForm) {
      const submit = studioForm.querySelector('button[type="submit"]');
      if (submit) submit.disabled = value;
    }
  }

  function resetStudio() {
    state.mode = 'general';
    studioPanel.hidden = true;
    studioDetails.value = '';
    chatMode.textContent = 'حالت عمومی';
    chatTitle.textContent = 'از چی شروع کنیم؟';
    document.querySelectorAll('.buty-tool-card[data-buty-mode]').forEach(button => button.setAttribute('aria-pressed', 'false'));
  }

  function clearConversation() {
    state.conversation = [];
    messages.replaceChildren();
    appendMessage('assistant', WELCOME);
    input.value = '';
    count.textContent = '۰ / ۶۰۰۰';
  }

  function startNewChat() {
    clearConversation();
    resetStudio();
    showToast('گفت‌وگوی تازه آماده است.');
    input.focus();
  }

  function selectMode(mode) {
    if (!Object.prototype.hasOwnProperty.call(STUDIOS, mode)) return;
    state.mode = mode;
    const studio = STUDIOS[mode];
    studioTitle.textContent = studio.title;
    studioDescription.textContent = studio.description;
    studioDetailsLabel.textContent = studio.label;
    studioDetails.placeholder = studio.placeholder;
    chatMode.textContent = studio.title;
    chatTitle.textContent = mode === 'general' ? 'از چی شروع کنیم؟' : studio.title;
    studioPanel.hidden = mode === 'general';
    document.querySelectorAll('.buty-tool-card[data-buty-mode]').forEach(button => {
      button.setAttribute('aria-pressed', String(button.dataset.butyMode === mode));
    });
    if (mode !== 'general') {
      studioPanel.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      studioDetails.focus({ preventScroll: true });
    }
  }

  async function checkSession() {
    const wasAuthenticated = state.authenticated;
    try {
      const response = await fetch('/api/auth/me', { method: 'GET', credentials: 'include', cache: 'no-store' });
      if (!response.ok) throw new Error('SESSION_CHECK_FAILED');
      const data = await response.json();
      state.authenticated = data?.authenticated === true;
    } catch {
      state.authenticated = false;
    }
    if (!state.authenticated && (wasAuthenticated || state.conversation.length)) {
      clearConversation();
      resetStudio();
    }
    sessionState.textContent = state.authenticated ? 'حساب Redlighte متصل است' : 'ورود لازم است';
    chatCard.hidden = !state.authenticated;
    loginNotice.hidden = state.authenticated;
  }

  function getConversationContext() {
    const recent = state.conversation.slice(-16);
    const context = [];
    let total = 0;
    for (let index = recent.length - 1; index >= 0; index--) {
      const item = recent[index];
      if (total + item.content.length > 18000) break;
      context.unshift(item);
      total += item.content.length;
    }
    while (context.length && context[0].role !== 'user') context.shift();
    return context;
  }

  async function requestAnswer(pending, mode) {
    if (!state.authenticated || state.sending) return;
    setSending(true);
    pending.querySelector('p').textContent = 'دارم به پرسشت فکر می‌کنم…';
    pending.classList.remove('buty-message-error');
    pending.classList.add('buty-message-pending');
    pending.querySelector('.buty-message-actions')?.remove();

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 90000);
    try {
      const response = await fetch('/api/buty/chat', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messages: getConversationContext(), mode }),
        signal: controller.signal
      });
      const payload = await response.json().catch(() => ({}));
      if (response.status === 401) {
        state.authenticated = false;
        clearConversation();
        resetStudio();
        await checkSession();
        showToast('نشستت منقضی شده؛ دوباره وارد حساب شو.');
        return;
      }
      if (!response.ok) throw new Error(payload?.error || 'ارسال پیام انجام نشد.');
      const answer = String(payload?.message || 'پاسخی دریافت نشد.');
      state.conversation.push({ role: 'assistant', content: answer });
      pending.querySelector('p').textContent = answer;
      pending.classList.remove('buty-message-pending');
      addMessageActions(pending, { copy: true });
    } catch (error) {
      pending.querySelector('p').textContent = error?.name === 'AbortError'
        ? 'زمان پاسخ‌گویی تمام شد. می‌تونی دوباره تلاش کنی.'
        : (error.message || 'ارتباط با BUTY برقرار نشد. دوباره تلاش کن.');
      pending.classList.remove('buty-message-pending');
      pending.classList.add('buty-message-error');
      addMessageActions(pending, { retry: () => requestAnswer(pending, mode) });
    } finally {
      clearTimeout(timeout);
      setSending(false);
      if (state.authenticated) input.focus();
    }
  }

  function sendMessage(value, displayValue) {
    const message = String(value || '').trim();
    if (!message || state.sending || !state.authenticated) return;
    state.conversation.push({ role: 'user', content: message });
    appendMessage('user', displayValue || message);
    input.value = '';
    count.textContent = '۰ / ۶۰۰۰';
    const pending = appendMessage('assistant', 'دارم به پرسشت فکر می‌کنم…');
    pending.classList.add('buty-message-pending');
    requestAnswer(pending, state.mode);
  }

  function buildStudioPrompt(mode, details) {
    const studio = STUDIOS[mode] || STUDIOS.general;
    const extra = details.trim() || 'یک راهنمای ساده و قابل شروع پیشنهاد بده و اگر لازم است فقط یک سؤال کوتاه بپرس.';
    return studio.prompt + '\nجزئیات انتخابی من: ' + extra +
      '\nپاسخ را به فارسی روان، مرحله‌ای و بدون قضاوت ارائه بده؛ گزینه‌های ساده و ملایم را در اولویت بگذار.';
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

  document.querySelectorAll('[data-buty-mode]').forEach(button => {
    button.addEventListener('click', () => {
      selectMode(button.dataset.butyMode);
      if (button.dataset.prompt) {
        input.value = button.dataset.prompt;
        input.dispatchEvent(new Event('input'));
        input.focus();
      }
    });
  });

  studioForm.addEventListener('submit', event => {
    event.preventDefault();
    const details = studioDetails.value.trim();
    const prompt = buildStudioPrompt(state.mode, details);
    sendMessage(prompt, details || 'یک راهنمای شروع برای من آماده کن.');
    studioDetails.value = '';
  });

  newChatButton.addEventListener('click', startNewChat);
  checkSession();
})();