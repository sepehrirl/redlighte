(() => {
  const $ = selector => document.querySelector(selector);
  const WELCOME = 'سلام! ✨ دوست داری درباره‌ی آرایش، طراحی ناخن، مو یا مراقبت عمومی زیبایی صحبت کنیم؟ هرچی توی ذهنته بپرس.';
  const LOCAL_CONSENT_KEY = 'buty-local-v1-consent';
  const LOCAL_DATA_KEY = 'buty-local-v1-data';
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
    },
    products: {
      title: 'راهنمای ترکیبات محصولات',
      description: 'برچسب محصولات آرایشی را ساده‌تر بخوان و دو فهرست ترکیبات را توصیفی مقایسه کن.',
      label: 'نام محصول یا فهرست ترکیبات چیست؟',
      placeholder: 'مثلاً فهرست ترکیبات روی بسته‌بندی را اینجا وارد کن…',
      prompt: 'در Product Guide ردلایت، ترکیبات محصولات آرایشی را به زبان ساده توضیح بده. درباره ایمنی یا اثربخشی قطعی ادعا نکن و تشخیص یا درمان ارائه نده.'
    }
  };

  const state = { sending: false, authenticated: false, mode: 'general', conversation: [], activeHistoryId: null, activeController: null, stopRequested: false };
  const localState = { enabled: false, historyEnabled: false, history: [], collections: [], routines: [], preferences: { colors: '', style: '', fragrance: '' }, saved: [] };
  const form = $('#butyComposer');
  const input = $('#butyInput');
  const messages = $('#butyMessages');
  const sendButton = $('#butySendButton');
  const stopButton = $('#butyStopButton');
  const count = $('#butyCharCount');
  const chatCard = $('#butyChatCard');
  const loginNotice = $('#butyLoginNotice');
  const sessionState = $('#butySessionState');
  const toast = $('#butyToast');
  const studioPanel = $('#butyStudioPanel');
  const studioForm = $('#butyStudioForm');
  const studioDetails = $('#butyStudioDetails');
  const productComparePanel = $('#butyProductComparePanel');
  const makeupPanel = $('#butyMakeupPanel');
  const nailPanel = $('#butyNailPanel');
  const skinPanel = $('#butySkinPanel');
  const hairPanel = $('#butyHairPanel');
  const stylePanel = $('#butyStylePanel');
  const fragrancePanel = $('#butyFragrancePanel');
  const productA = $('#butyProductA');
  const productB = $('#butyProductB');
  const studioSubmit = $('#butyStudioSubmit');
  const studioTitle = $('#butyStudioTitle');
  const studioDescription = $('#butyStudioDescription');
  const studioDetailsLabel = $('#butyStudioDetailsLabel');
  const chatTitle = $('#buty-chat-title');
  const chatMode = $('#butyChatMode');
  const newChatButton = $('#butyNewChat');
  const localConsent = $('#butyLocalConsent');
  const localWorkspace = $('#butyLocalWorkspace');
  const preferencesForm = $('#butyPreferencesForm');
  const savedIdeas = $('#butySavedIdeas');
  const savedCount = $('#butySavedCount');
  const historyConsent = $('#butyHistoryConsent');
  const historyPanel = $('#butyHistoryPanel');
  const historySearch = $('#butyHistorySearch');
  const historyFilter = $('#butyHistoryFilter');
  const historyList = $('#butyHistoryList');
  const historyCount = $('#butyHistoryCount');
  const collectionForm = $('#butyCollectionForm');
  const collectionName = $('#butyCollectionName');
  const collectionFilter = $('#butyCollectionFilter');
  const collectionList = $('#butyCollectionList');
  const routineForm = $('#butyRoutineForm');
  const routineName = $('#butyRoutineName');
  const routineTiming = $('#butyRoutineTiming');
  const routineList = $('#butyRoutineList');
  const routineNotifications = $('#butyRoutineNotifications');
  const routineReminderStatus = $('#butyRoutineReminderStatus');
  let routineReminderTimer = null;
  const supportForm = $('#butySupportForm');
  const supportIssue = $('#butySupportIssue');
  const supportOutput = $('#butySupportOutput');
  const supportReport = $('#butySupportReport');
  const supportCopy = $('#butySupportCopy');

  function showToast(message) {
    toast.textContent = message;
    toast.classList.add('is-visible');
    clearTimeout(showToast.timeout);
    showToast.timeout = setTimeout(() => toast.classList.remove('is-visible'), 2800);
  }

  function appendMessage(role, text, conversationIndex) {
    const article = document.createElement('article');
    article.className = 'buty-message ' + (role === 'user' ? 'buty-message-user' : 'buty-message-ai');
    if (Number.isInteger(conversationIndex) && conversationIndex >= 0) article.dataset.conversationIndex = String(conversationIndex);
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
    if (options.save && localState.enabled) {
      const save = document.createElement('button');
      save.type = 'button';
      save.textContent = 'ذخیره ایده';
      save.setAttribute('aria-label', 'ذخیره این پاسخ در فضای شخصی');
      save.addEventListener('click', () => saveLocalIdea(article.querySelector('p').textContent));
      actions.append(save);
    }
    if (options.edit) {
      const edit = document.createElement('button');
      edit.type = 'button';
      edit.textContent = 'ویرایش پیام';
      edit.setAttribute('aria-label', 'ویرایش این پیام و ادامه از همین نقطه');
      edit.addEventListener('click', () => editUserMessage(article));
      actions.append(edit);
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

  function editUserMessage(article) {
    if (state.sending) {
      showToast('ابتدا پاسخ جاری را متوقف کن یا منتظر پایان آن بمان.');
      return;
    }
    const index = Number(article?.dataset?.conversationIndex);
    const message = state.conversation[index];
    if (!Number.isInteger(index) || !message || message.role !== 'user') return;
    input.value = message.content;
    state.conversation = state.conversation.slice(0, index);
    state.activeHistoryId = null;
    messages.replaceChildren();
    appendMessage('assistant', WELCOME);
    state.conversation.forEach((item, conversationIndex) => {
      const restored = appendMessage(item.role, item.content, conversationIndex);
      if (item.role === 'assistant') addMessageActions(restored, { copy: true, save: true });
      else addMessageActions(restored, { edit: true });
    });
    input.dispatchEvent(new Event('input'));
    input.focus();
    showToast('پیام برای ویرایش آماده شد؛ نسخه ذخیره‌شده قبلی در تاریخچه می‌ماند.');
  }

  function setSending(value) {
    state.sending = value;
    sendButton.disabled = value;
    sendButton.textContent = value ? '…' : '↑';
    sendButton.setAttribute('aria-label', value ? 'در حال ارسال' : 'ارسال پیام');
    stopButton.hidden = !value;
    stopButton.disabled = !value;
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
    productA.value = '';
    productB.value = '';
    makeupPanel.hidden = true;
    nailPanel.hidden = true;
    skinPanel.hidden = true;
    hairPanel.hidden = true;
    stylePanel.hidden = true;
    fragrancePanel.hidden = true;
    $('#butyFragranceFamily').value = '';
    $('#butyFragranceIntensity').value = 'light';
    $('#butyFragranceOccasion').value = '';
    $('#butyFragranceNotes').value = '';
    $('#butyStyleOccasion').value = '';
    $('#butyStyleMood').value = '';
    $('#butyStyleColors').value = '';
    $('#butyStyleItems').value = '';
    $('#butyHairLength').value = '';
    $('#butyHairTexture').value = '';
    $('#butyHairGoal').value = 'everyday';
    $('#butyHairTools').value = '';
    $('#butySkinFocus').value = '';
    $('#butySkinRoutine').value = 'minimal';
    $('#butySkinProducts').value = '';
    $('#butyNailOccasion').value = '';
    $('#butyNailStyle').value = '';
    $('#butyNailPalette').value = '';
    $('#butyNailDetails').value = '';
    $('#butyMakeupOccasion').value = '';
    $('#butyMakeupMood').value = '';
    $('#butyMakeupPalette').value = '';
    $('#butyMakeupProducts').value = '';
    studioDetailsLabel.hidden = false;
    studioDetails.hidden = false;
    productComparePanel.hidden = true;
    studioSubmit.firstChild.textContent = 'ساخت راهنما ';
    chatMode.textContent = 'حالت عمومی';
    chatTitle.textContent = 'از چی شروع کنیم؟';
    document.querySelectorAll('.buty-tool-card[data-buty-mode]').forEach(button => button.setAttribute('aria-pressed', 'false'));
  }

  function clearConversation() {
    state.conversation = [];
    state.activeHistoryId = null;
    messages.replaceChildren();
    appendMessage('assistant', WELCOME);
    input.value = '';
    count.textContent = '۰ / ۶۰۰۰';
  }

  function startNewChat() {
    saveCurrentConversation();
    clearConversation();
    resetStudio();
    showToast('گفت‌وگوی تازه آماده است.');
    input.focus();
  }

  function emptyLocalData() {
    return { preferences: { colors: '', style: '', fragrance: '' }, saved: [], historyEnabled: false, history: [], collections: [], routines: [] };
  }

  function loadLocalData() {
    try {
      const parsed = JSON.parse(localStorage.getItem(LOCAL_DATA_KEY) || 'null');
      if (!parsed || typeof parsed !== 'object') return;
      const preferences = parsed.preferences && typeof parsed.preferences === 'object' ? parsed.preferences : {};
      localState.preferences = {
        colors: typeof preferences.colors === 'string' ? preferences.colors.slice(0, 160) : '',
        style: typeof preferences.style === 'string' ? preferences.style.slice(0, 40) : '',
        fragrance: typeof preferences.fragrance === 'string' ? preferences.fragrance.slice(0, 40) : ''
      };
      localState.collections = Array.isArray(parsed.collections)
        ? parsed.collections.filter(item => item && typeof item.id === 'string' && typeof item.name === 'string')
          .slice(0, 20).map(item => ({
            id: item.id.slice(0, 80),
            name: item.name.trim().replace(/\s+/g, ' ').slice(0, 32),
            createdAt: typeof item.createdAt === 'string' ? item.createdAt : ''
          })).filter(item => item.name.length > 0)
        : [];
      localState.routines = Array.isArray(parsed.routines)
        ? parsed.routines.filter(item => item && typeof item.id === 'string' && typeof item.name === 'string')
          .slice(0, 10).map(item => ({
            id: item.id.slice(0, 80),
            name: item.name.trim().replace(/\s+/g, ' ').slice(0, 40),
            timing: ['morning', 'evening', 'event', 'anytime'].includes(item.timing) ? item.timing : 'anytime',
            reminderTime: typeof item.reminderTime === 'string' && /^\d{2}:\d{2}$/.test(item.reminderTime) ? item.reminderTime : '',
            lastNotifiedOn: typeof item.lastNotifiedOn === 'string' ? item.lastNotifiedOn : '',
            createdAt: typeof item.createdAt === 'string' ? item.createdAt : '',
            steps: Array.isArray(item.steps) ? item.steps.filter(step => step && typeof step.id === 'string' && typeof step.title === 'string')
              .slice(0, 20).map(step => ({
                id: step.id.slice(0, 80),
                title: step.title.trim().slice(0, 120),
                completedOn: typeof step.completedOn === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(step.completedOn) ? step.completedOn : ''
              })).filter(step => step.title.length > 0) : []
          })).filter(item => item.name.length > 0)
        : [];
      const collectionIds = new Set(localState.collections.map(item => item.id));
      localState.saved = Array.isArray(parsed.saved)
        ? parsed.saved.filter(item => item && typeof item.content === 'string').slice(0, 50).map(item => ({
          id: String(item.id || Date.now()),
          content: item.content.slice(0, 4000),
          savedAt: typeof item.savedAt === 'string' ? item.savedAt : '',
          collectionId: typeof item.collectionId === 'string' && collectionIds.has(item.collectionId) ? item.collectionId : ''
        }))
        : [];
      localState.historyEnabled = parsed.historyEnabled === true;
      localState.history = localState.historyEnabled && Array.isArray(parsed.history)
        ? parsed.history.filter(item => item && typeof item.id === 'string' && Array.isArray(item.messages))
          .slice(0, 30).map(item => ({
            id: item.id.slice(0, 80),
            title: typeof item.title === 'string' ? item.title.slice(0, 60) : 'گفتگوی ذخیره‌شده',
            mode: Object.prototype.hasOwnProperty.call(STUDIOS, item.mode) ? item.mode : 'general',
            updatedAt: typeof item.updatedAt === 'string' ? item.updatedAt : '',
            archived: item.archived === true,
            messages: item.messages.filter(message => message && (message.role === 'user' || message.role === 'assistant') && typeof message.content === 'string')
              .slice(-16).map(message => ({ role: message.role, content: message.content.trim().slice(0, 6000) }))
          })).filter(item => item.messages.length > 0)
        : [];
    } catch {
      Object.assign(localState, emptyLocalData());
      showToast('داده‌های محلی قابل خواندن نبودند.');
    }
  }

  function persistLocalData() {
    if (!localState.enabled) return false;
    try {
      localStorage.setItem(LOCAL_DATA_KEY, JSON.stringify({
        version: 4,
        preferences: localState.preferences,
        saved: localState.saved.slice(0, 50),
        collections: localState.collections.slice(0, 20),
        routines: localState.routines.slice(0, 10),
        historyEnabled: localState.historyEnabled,
        history: localState.historyEnabled ? localState.history.slice(0, 30) : []
      }));
      return true;
    } catch {
      showToast('ذخیره‌سازی در این دستگاه در دسترس نیست.');
      return false;
    }
  }

  function saveCurrentConversation() {
    if (!localState.enabled || !localState.historyEnabled || !state.conversation.length) return;
    const messagesToSave = getConversationContext()
      .filter(item => item && (item.role === 'user' || item.role === 'assistant') && typeof item.content === 'string')
      .map(item => ({ role: item.role, content: item.content.slice(0, 6000) }));
    if (!messagesToSave.length) return;
    const existing = localState.history.find(item => item.id === state.activeHistoryId);
    const firstUser = messagesToSave.find(item => item.role === 'user');
    const id = state.activeHistoryId || (typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : String(Date.now()));
    const record = {
      id,
      title: existing?.title || (firstUser?.content || 'گفتگوی تازه').replace(/\s+/g, ' ').slice(0, 60),
      mode: state.mode,
      updatedAt: new Date().toISOString(),
      archived: existing?.archived === true,
      messages: messagesToSave
    };
    const previousHistory = localState.history;
    const previousId = state.activeHistoryId;
    state.activeHistoryId = id;
    localState.history = [record, ...localState.history.filter(item => item.id !== id)].slice(0, 30);
    if (persistLocalData()) {
      renderHistory();
    } else {
      localState.history = previousHistory;
      state.activeHistoryId = previousId;
      renderHistory();
    }
  }

  function setHistoryConsent(enabled) {
    if (!localState.enabled) {
      historyConsent.checked = false;
      showToast('ابتدا فضای شخصی همین دستگاه را فعال کن.');
      return;
    }
    if (!enabled && localState.history.length && !window.confirm('ذخیره تاریخچه خاموش شود و همه گفتگوهای ذخیره‌شده از این دستگاه پاک شوند؟')) {
      historyConsent.checked = true;
      return;
    }
    const previousEnabled = localState.historyEnabled;
    const previousHistory = localState.history;
    localState.historyEnabled = enabled;
    if (!enabled) {
      localState.history = [];
      state.activeHistoryId = null;
    }
    if (!persistLocalData()) {
      localState.historyEnabled = previousEnabled;
      localState.history = previousHistory;
      historyConsent.checked = previousEnabled;
      return;
    }
    historyPanel.hidden = !enabled;
    renderHistory();
    if (enabled) saveCurrentConversation();
    showToast(enabled ? 'ذخیره تاریخچه گفتگوها روی همین دستگاه فعال شد.' : 'تاریخچه گفتگوهای این دستگاه پاک شد.');
  }

  function renderHistory() {
    if (!historyList || !historyCount) return;
    historyList.replaceChildren();
    const total = localState.history.length;
    historyCount.textContent = total.toLocaleString('fa-IR') + ' گفتگو';
    if (!localState.historyEnabled) {
      const empty = document.createElement('p');
      empty.className = 'buty-local-empty';
      empty.textContent = 'ذخیره تاریخچه خاموش است.';
      historyList.append(empty);
      return;
    }
    const query = historySearch.value.trim().toLocaleLowerCase('fa-IR');
    const filter = historyFilter.value;
    const records = localState.history.filter(item => {
      const matchesFilter = filter === 'all' || (filter === 'archived' ? item.archived : !item.archived);
      const matchesQuery = !query || (item.title + ' ' + item.messages.map(message => message.content).join(' ')).toLocaleLowerCase('fa-IR').includes(query);
      return matchesFilter && matchesQuery;
    });
    if (!records.length) {
      const empty = document.createElement('p');
      empty.className = 'buty-local-empty';
      empty.textContent = query ? 'گفتگویی با این عبارت پیدا نشد.' : 'هنوز گفتگویی در این فهرست نیست.';
      historyList.append(empty);
      return;
    }
    records.forEach(record => {
      const card = document.createElement('article');
      card.className = 'buty-history-item';
      const heading = document.createElement('h4');
      heading.textContent = record.title;
      const meta = document.createElement('p');
      const date = record.updatedAt ? new Date(record.updatedAt) : null;
      meta.textContent = (date && !Number.isNaN(date.getTime()) ? date.toLocaleString('fa-IR') : 'زمان نامشخص') + ' · ' + (record.archived ? 'بایگانی‌شده' : 'فعال');
      const actions = document.createElement('div');
      actions.className = 'buty-history-actions';
      const open = document.createElement('button');
      open.type = 'button';
      open.textContent = 'بازکردن';
      open.addEventListener('click', () => openSavedConversation(record.id));
      const rename = document.createElement('button');
      rename.type = 'button';
      rename.textContent = 'تغییر نام';
      rename.addEventListener('click', () => renameSavedConversation(record.id));
      const archive = document.createElement('button');
      archive.type = 'button';
      archive.textContent = record.archived ? 'بازگردانی' : 'بایگانی';
      archive.addEventListener('click', () => archiveSavedConversation(record.id));
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.textContent = 'حذف';
      remove.addEventListener('click', () => deleteSavedConversation(record.id));
      actions.append(open, rename, archive, remove);
      card.append(heading, meta, actions);
      historyList.append(card);
    });
  }

  function openSavedConversation(id) {
    if (chatCard.hidden) {
      showToast('برای بازکردن گفتگو، ابتدا وارد حساب Redlighte شو.');
      return;
    }
    const record = localState.history.find(item => item.id === id);
    if (!record) return;
    state.activeHistoryId = record.id;
    state.conversation = record.messages.map(item => ({ role: item.role, content: item.content }));
    selectMode(record.mode);
    messages.replaceChildren();
    state.conversation.forEach((item, conversationIndex) => {
      const article = appendMessage(item.role, item.content, conversationIndex);
      if (item.role === 'assistant') addMessageActions(article, { copy: true, save: true });
      else addMessageActions(article, { edit: true });
    });
    input.value = '';
    count.textContent = '۰ / ۶۰۰۰';
    input.focus();
    showToast('گفتگو از حافظه همین دستگاه باز شد.');
  }

  function renameSavedConversation(id) {
    const record = localState.history.find(item => item.id === id);
    if (!record) return;
    const nextTitle = window.prompt('نام تازه گفتگو را وارد کن:', record.title);
    if (typeof nextTitle !== 'string') return;
    const title = nextTitle.trim().replace(/\s+/g, ' ').slice(0, 60);
    if (!title) {
      showToast('نام گفتگو نمی‌تواند خالی باشد.');
      return;
    }
    const previous = record.title;
    record.title = title;
    if (persistLocalData()) {
      renderHistory();
      showToast('نام گفتگو تغییر کرد.');
    } else {
      record.title = previous;
    }
  }

  function archiveSavedConversation(id) {
    const record = localState.history.find(item => item.id === id);
    if (!record) return;
    record.archived = !record.archived;
    if (persistLocalData()) renderHistory();
    else record.archived = !record.archived;
  }

  function deleteSavedConversation(id) {
    if (!window.confirm('این گفتگو از حافظه همین دستگاه حذف شود؟')) return;
    const previous = localState.history;
    const previousActiveId = state.activeHistoryId;
    localState.history = localState.history.filter(item => item.id !== id);
    if (state.activeHistoryId === id) state.activeHistoryId = null;
    if (persistLocalData()) {
      renderHistory();
      showToast('گفتگو حذف شد.');
    } else {
      localState.history = previous;
      state.activeHistoryId = previousActiveId;
    }
  }

  function renderSavedIdeas() {
    savedIdeas.replaceChildren();
    const filter = collectionFilter.value || 'all';
    const visibleItems = localState.saved.filter(item =>
      filter === 'all' || (filter === 'none' ? !item.collectionId : item.collectionId === filter)
    );
    savedCount.textContent = (filter === 'all'
      ? localState.saved.length
      : visibleItems.length).toLocaleString('fa-IR') + ' مورد';
    if (!visibleItems.length) {
      const empty = document.createElement('p');
      empty.className = 'buty-local-empty';
      empty.textContent = localState.saved.length
        ? 'در این مجموعه هنوز ایده‌ای نیست.'
        : 'هنوز ایده‌ای ذخیره نکرده‌ای. می‌توانی پاسخ‌های BUTY را به این بخش اضافه کنی.';
      savedIdeas.append(empty);
      return;
    }
    visibleItems.forEach(item => {
      const card = document.createElement('article');
      card.className = 'buty-saved-item';
      const paragraph = document.createElement('p');
      paragraph.textContent = item.content;
      const move = document.createElement('select');
      move.setAttribute('aria-label', 'انتقال ایده به مجموعه');
      const noCollection = document.createElement('option');
      noCollection.value = '';
      noCollection.textContent = 'بدون مجموعه';
      move.append(noCollection);
      localState.collections.forEach(collection => {
        const option = document.createElement('option');
        option.value = collection.id;
        option.textContent = collection.name;
        move.append(option);
      });
      move.value = item.collectionId || '';
      move.addEventListener('change', () => {
        const previous = item.collectionId || '';
        item.collectionId = move.value;
        if (persistLocalData()) {
          renderCollections();
          renderSavedIdeas();
        } else {
          item.collectionId = previous;
          move.value = previous;
        }
      });
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.textContent = 'حذف';
      remove.setAttribute('aria-label', 'حذف ایده ذخیره‌شده');
      remove.addEventListener('click', () => {
        const previous = localState.saved;
        localState.saved = localState.saved.filter(saved => saved.id !== item.id);
        if (persistLocalData()) {
          renderCollections();
          renderSavedIdeas();
        } else {
          localState.saved = previous;
        }
      });
      card.append(paragraph, move, remove);
      savedIdeas.append(card);
    });
  }

  function getRoutineDateKey() {
    const date = new Date();
    return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-');
  }

  function renderRoutines() {
    routineList.replaceChildren();
    if (!localState.routines.length) {
      const empty = document.createElement('p');
      empty.className = 'buty-local-empty';
      empty.textContent = 'هنوز برنامه‌ای نساخته‌ای. می‌توانی یک چک‌لیست ساده و دلخواه بسازی.';
      routineList.append(empty);
      return;
    }
    const today = getRoutineDateKey();
    const timingLabels = { anytime: 'هر زمان', morning: 'صبح', evening: 'عصر یا شب', event: 'پیش از مناسبت' };
    localState.routines.forEach(routine => {
      const card = document.createElement('article');
      card.className = 'buty-routine-card';
      const header = document.createElement('div');
      header.className = 'buty-routine-card-heading';
      const heading = document.createElement('h4');
      heading.textContent = routine.name;
      const completed = routine.steps.filter(step => step.completedOn === today).length;
      const meta = document.createElement('span');
      meta.textContent = (timingLabels[routine.timing] || timingLabels.anytime) + ' · ' + completed.toLocaleString('fa-IR') + ' از ' + routine.steps.length.toLocaleString('fa-IR') + ' مورد امروز';
      const reminder = document.createElement('input');
      reminder.type = 'time';
      reminder.value = routine.reminderTime || '';
      reminder.setAttribute('aria-label', 'زمان یادآور برای ' + routine.name);
      reminder.addEventListener('change', () => updateRoutineReminder(routine.id, reminder.value));
      const actions = document.createElement('div');
      actions.className = 'buty-routine-actions';
      const rename = document.createElement('button');
      rename.type = 'button';
      rename.textContent = 'تغییر نام';
      rename.addEventListener('click', () => renameRoutine(routine.id));
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.textContent = 'حذف برنامه';
      remove.addEventListener('click', () => deleteRoutine(routine.id));
      actions.append(rename, remove);
      header.append(heading, meta, reminder, actions);

      const stepForm = document.createElement('form');
      stepForm.className = 'buty-routine-step-form';
      const stepInput = document.createElement('input');
      stepInput.type = 'text';
      stepInput.maxLength = 120;
      stepInput.placeholder = 'افزودن یک کار دلخواه…';
      stepInput.setAttribute('aria-label', 'کار تازه برای ' + routine.name);
      const add = document.createElement('button');
      add.type = 'submit';
      add.textContent = 'افزودن';
      stepForm.append(stepInput, add);
      stepForm.addEventListener('submit', event => addRoutineStep(event, routine.id, stepInput));

      const steps = document.createElement('div');
      steps.className = 'buty-routine-steps';
      if (!routine.steps.length) {
        const emptySteps = document.createElement('p');
        emptySteps.className = 'buty-local-empty';
        emptySteps.textContent = 'هنوز موردی به این برنامه اضافه نشده است.';
        steps.append(emptySteps);
      }
      routine.steps.forEach(step => {
        const row = document.createElement('div');
        row.className = 'buty-routine-step';
        const label = document.createElement('label');
        const checkbox = document.createElement('input');
        checkbox.type = 'checkbox';
        checkbox.checked = step.completedOn === today;
        checkbox.addEventListener('change', () => toggleRoutineStep(routine.id, step.id, checkbox.checked));
        const title = document.createElement('span');
        title.textContent = step.title;
        label.append(checkbox, title);
        const deleteStep = document.createElement('button');
        deleteStep.type = 'button';
        deleteStep.textContent = 'حذف';
        deleteStep.setAttribute('aria-label', 'حذف مورد ' + step.title);
        deleteStep.addEventListener('click', () => removeRoutineStep(routine.id, step.id));
        row.append(label, deleteStep);
        steps.append(row);
      });
      card.append(header, stepForm, steps);
      routineList.append(card);
    });
  }

  function createRoutine(event) {
    event.preventDefault();
    if (!localState.enabled) return;
    const name = routineName.value.trim().replace(/\s+/g, ' ').slice(0, 40);
    if (name.length < 2) {
      showToast('نام برنامه باید دست‌کم دو نویسه باشد.');
      return;
    }
    if (localState.routines.length >= 10) {
      showToast('حداکثر ۱۰ برنامه می‌توانی بسازی.');
      return;
    }
    if (localState.routines.some(item => item.name.toLocaleLowerCase('fa-IR') === name.toLocaleLowerCase('fa-IR'))) {
      showToast('برنامه‌ای با این نام وجود دارد.');
      return;
    }
    const previous = localState.routines;
    localState.routines = [...localState.routines, {
      id: (typeof crypto !== 'undefined' && crypto.randomUUID) ? crypto.randomUUID() : String(Date.now()),
      name,
      timing: ['morning', 'evening', 'event', 'anytime'].includes(routineTiming.value) ? routineTiming.value : 'anytime',
      reminderTime: '',
      lastNotifiedOn: '',
      createdAt: new Date().toISOString(),
      steps: []
    }];
    if (persistLocalData()) {
      routineName.value = '';
      renderRoutines();
      scheduleRoutineReminders();
      showToast('برنامه شخصی ساخته شد.');
    } else {
      localState.routines = previous;
    }
  }

  function addRoutineStep(event, routineId, inputElement) {
    event.preventDefault();
    const routine = localState.routines.find(item => item.id === routineId);
    const title = inputElement.value.trim().slice(0, 120);
    if (!routine || !title) return;
    if (routine.steps.length >= 20) {
      showToast('هر برنامه حداکثر ۲۰ مورد می‌تواند داشته باشد.');
      return;
    }
    const previous = routine.steps;
    routine.steps = [...routine.steps, {
      id: (typeof crypto !== 'undefined' && crypto.randomUUID) ? crypto.randomUUID() : String(Date.now()),
      title,
      completedOn: ''
    }];
    if (persistLocalData()) {
      renderRoutines();
      showToast('مورد به برنامه اضافه شد.');
    } else {
      routine.steps = previous;
    }
  }

  function toggleRoutineStep(routineId, stepId, checked) {
    const routine = localState.routines.find(item => item.id === routineId);
    const step = routine?.steps.find(item => item.id === stepId);
    if (!step) return;
    const previous = step.completedOn;
    step.completedOn = checked ? getRoutineDateKey() : '';
    if (persistLocalData()) renderRoutines();
    else {
      step.completedOn = previous;
      renderRoutines();
    }
  }

  function removeRoutineStep(routineId, stepId) {
    const routine = localState.routines.find(item => item.id === routineId);
    if (!routine) return;
    const previous = routine.steps;
    routine.steps = routine.steps.filter(item => item.id !== stepId);
    if (persistLocalData()) renderRoutines();
    else routine.steps = previous;
  }

  function updateRoutineReminder(id, time) {
    const routine = localState.routines.find(item => item.id === id);
    if (!routine) return;
    const previous = routine.reminderTime || '';
    routine.reminderTime = /^\d{2}:\d{2}$/.test(time) ? time : '';
    if (persistLocalData()) {
      renderRoutines();
      scheduleRoutineReminders();
    } else {
      routine.reminderTime = previous;
      renderRoutines();
    }
  }

  async function requestRoutineNotifications() {
    if (typeof Notification === 'undefined') {
      routineReminderStatus.textContent = 'اعلان‌های مرورگر در این محیط پشتیبانی نمی‌شوند.';
      showToast('اعلان‌های مرورگر در دسترس نیستند.');
      return;
    }
    try {
      const permission = await Notification.requestPermission();
      if (permission === 'granted') {
        scheduleRoutineReminders();
        showToast('اجازه اعلان دریافت شد.');
      } else {
        routineReminderStatus.textContent = permission === 'denied' ? 'اجازه اعلان رد شده است؛ از تنظیمات مرورگر می‌توانی آن را تغییر بدهی.' : 'اجازه اعلان هنوز داده نشده است.';
      }
    } catch {
      routineReminderStatus.textContent = 'دریافت اجازه اعلان ممکن نشد.';
    }
  }

  function scheduleRoutineReminders() {
    if (routineReminderTimer) clearInterval(routineReminderTimer);
    routineReminderTimer = null;
    if (!localState.enabled || typeof Notification === 'undefined' || Notification.permission !== 'granted') {
      routineReminderStatus.textContent = 'اعلان‌ها خاموش‌اند.';
      return;
    }
    const check = () => {
      if (!localState.enabled || Notification.permission !== 'granted') return;
      const now = new Date();
      const currentTime = [String(now.getHours()).padStart(2, '0'), String(now.getMinutes()).padStart(2, '0')].join(':');
      const today = getRoutineDateKey();
      localState.routines.forEach(routine => {
        if (!routine.reminderTime || currentTime < routine.reminderTime || routine.lastNotifiedOn === today) return;
        if (routine.steps.length && routine.steps.every(step => step.completedOn === today)) return;
        try {
          new Notification('یادآور BUTY', { body: 'زمان برنامه شخصی‌ات رسیده؛ هر موردی را که خواستی انجام بده.' });
          routine.lastNotifiedOn = today;
          persistLocalData();
        } catch {
          routineReminderStatus.textContent = 'ارسال اعلان در این مرورگر ممکن نشد.';
        }
      });
    };
    routineReminderStatus.textContent = localState.routines.some(item => item.reminderTime)
      ? 'اجازه اعلان فعال است؛ یادآوری فقط هنگام باز بودن BUTY بررسی می‌شود.'
      : 'اجازه اعلان فعال است؛ برای یادآوری، ساعت هر برنامه را انتخاب کن.';
    check();
    routineReminderTimer = setInterval(check, 60000);
  }

  function renameRoutine(id) {
    const routine = localState.routines.find(item => item.id === id);
    if (!routine) return;
    const nextName = window.prompt('نام تازه برنامه را وارد کن:', routine.name);
    if (typeof nextName !== 'string') return;
    const name = nextName.trim().replace(/\s+/g, ' ').slice(0, 40);
    if (name.length < 2) {
      showToast('نام برنامه باید دست‌کم دو نویسه باشد.');
      return;
    }
    if (localState.routines.some(item => item.id !== id && item.name.toLocaleLowerCase('fa-IR') === name.toLocaleLowerCase('fa-IR'))) {
      showToast('برنامه‌ای با این نام وجود دارد.');
      return;
    }
    const previous = routine.name;
    routine.name = name;
    if (persistLocalData()) renderRoutines();
    else routine.name = previous;
  }

  function deleteRoutine(id) {
    const routine = localState.routines.find(item => item.id === id);
    if (!routine || !window.confirm('برنامه «' + routine.name + '» و موارد داخل آن حذف شوند؟')) return;
    const previous = localState.routines;
    localState.routines = localState.routines.filter(item => item.id !== id);
    if (persistLocalData()) {
      renderRoutines();
      scheduleRoutineReminders();
      showToast('برنامه حذف شد.');
    } else {
      localState.routines = previous;
    }
  }

  function renderCollections() {
    const selected = collectionFilter.value || 'all';
    collectionFilter.replaceChildren();
    const options = [
      { value: 'all', label: 'همه ایده‌ها' },
      { value: 'none', label: 'بدون مجموعه' },
      ...localState.collections.map(item => ({ value: item.id, label: item.name }))
    ];
    options.forEach(item => {
      const option = document.createElement('option');
      option.value = item.value;
      option.textContent = item.label;
      collectionFilter.append(option);
    });
    collectionFilter.value = options.some(item => item.value === selected) ? selected : 'all';

    collectionList.replaceChildren();
    if (!localState.collections.length) {
      const empty = document.createElement('p');
      empty.className = 'buty-local-empty';
      empty.textContent = 'هنوز مجموعه‌ای نساخته‌ای.';
      collectionList.append(empty);
      return;
    }
    localState.collections.forEach(collection => {
      const card = document.createElement('article');
      card.className = 'buty-collection-item';
      const title = document.createElement('strong');
      title.textContent = collection.name;
      const count = document.createElement('span');
      count.textContent = localState.saved.filter(item => item.collectionId === collection.id).length.toLocaleString('fa-IR') + ' ایده';
      const actions = document.createElement('div');
      actions.className = 'buty-collection-actions';
      const show = document.createElement('button');
      show.type = 'button';
      show.textContent = 'نمایش';
      show.addEventListener('click', () => {
        collectionFilter.value = collection.id;
        renderSavedIdeas();
        savedIdeas.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      });
      const rename = document.createElement('button');
      rename.type = 'button';
      rename.textContent = 'تغییر نام';
      rename.addEventListener('click', () => renameCollection(collection.id));
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.textContent = 'حذف';
      remove.addEventListener('click', () => deleteCollection(collection.id));
      actions.append(show, rename, remove);
      card.append(title, count, actions);
      collectionList.append(card);
    });
  }

  function createCollection(event) {
    event.preventDefault();
    if (!localState.enabled) return;
    const name = collectionName.value.trim().replace(/\s+/g, ' ').slice(0, 32);
    if (name.length < 2) {
      showToast('نام مجموعه باید دست‌کم دو نویسه باشد.');
      return;
    }
    if (localState.collections.length >= 20) {
      showToast('حداکثر ۲۰ مجموعه می‌توانی بسازی.');
      return;
    }
    if (localState.collections.some(item => item.name.toLocaleLowerCase('fa-IR') === name.toLocaleLowerCase('fa-IR'))) {
      showToast('مجموعه‌ای با این نام وجود دارد.');
      return;
    }
    const previous = localState.collections;
    const collection = {
      id: (typeof crypto !== 'undefined' && crypto.randomUUID) ? crypto.randomUUID() : String(Date.now()),
      name,
      createdAt: new Date().toISOString()
    };
    localState.collections = [...localState.collections, collection];
    if (persistLocalData()) {
      collectionName.value = '';
      renderCollections();
      collectionFilter.value = collection.id;
      renderSavedIdeas();
      showToast('مجموعه تازه ساخته شد.');
    } else {
      localState.collections = previous;
    }
  }

  function renameCollection(id) {
    const collection = localState.collections.find(item => item.id === id);
    if (!collection) return;
    const nextName = window.prompt('نام تازه مجموعه را وارد کن:', collection.name);
    if (typeof nextName !== 'string') return;
    const name = nextName.trim().replace(/\s+/g, ' ').slice(0, 32);
    if (name.length < 2) {
      showToast('نام مجموعه باید دست‌کم دو نویسه باشد.');
      return;
    }
    if (localState.collections.some(item => item.id !== id && item.name.toLocaleLowerCase('fa-IR') === name.toLocaleLowerCase('fa-IR'))) {
      showToast('مجموعه‌ای با این نام وجود دارد.');
      return;
    }
    const previous = collection.name;
    collection.name = name;
    if (persistLocalData()) renderCollections();
    else collection.name = previous;
  }

  function deleteCollection(id) {
    const collection = localState.collections.find(item => item.id === id);
    if (!collection || !window.confirm('مجموعه «' + collection.name + '» حذف شود؟ ایده‌های داخل آن به «بدون مجموعه» منتقل می‌شوند.')) return;
    const previousCollections = localState.collections;
    const previousSaved = localState.saved;
    localState.collections = localState.collections.filter(item => item.id !== id);
    localState.saved = localState.saved.map(item => item.collectionId === id ? { ...item, collectionId: '' } : item);
    if (collectionFilter.value === id) collectionFilter.value = 'all';
    if (persistLocalData()) {
      renderCollections();
      renderSavedIdeas();
      showToast('مجموعه حذف شد؛ ایده‌ها باقی ماندند.');
    } else {
      localState.collections = previousCollections;
      localState.saved = previousSaved;
      renderCollections();
      renderSavedIdeas();
    }
  }

  function renderPreferences() {
    $('#butyFavoriteColors').value = localState.preferences.colors;
    $('#butyPreferredStyle').value = localState.preferences.style;
    $('#butyPreferredFragrance').value = localState.preferences.fragrance;
  }

  function saveLocalPreferences(event) {
    event.preventDefault();
    if (!localState.enabled) return;
    const previous = { ...localState.preferences };
    localState.preferences = {
      colors: $('#butyFavoriteColors').value.trim().slice(0, 160),
      style: $('#butyPreferredStyle').value,
      fragrance: $('#butyPreferredFragrance').value
    };
    if (persistLocalData()) {
      showToast('ترجیحاتت روی همین دستگاه ذخیره شد.');
    } else {
      localState.preferences = previous;
      renderPreferences();
    }
  }

  function buildPreferenceContext(preferences) {
    const details = [];
    if (preferences.colors) details.push('رنگ‌های مورد علاقه: ' + preferences.colors);
    const styleLabels = {
      simple: 'ساده و روزمره',
      classic: 'کلاسیک',
      creative: 'خلاقانه و رنگی',
      minimal: 'مینیمال',
      varied: 'متنوع؛ بسته به موقعیت'
    };
    const fragranceLabels = {
      fresh: 'تازه و مرکباتی',
      floral: 'گلی',
      woody: 'چوبی',
      sweet: 'شیرین و گرم',
      soft: 'ملایم و تمیز'
    };
    if (styleLabels[preferences.style]) details.push('حال‌وهوای استایل: ' + styleLabels[preferences.style]);
    if (fragranceLabels[preferences.fragrance]) details.push('خانواده رایحه مورد علاقه: ' + fragranceLabels[preferences.fragrance]);
    if (!details.length) return '';
    return 'ترجیحات اختیاری من (فقط اگر به این درخواست مربوط‌اند در نظر بگیر): ' +
      details.join('؛ ') + '. این موارد سلیقه شخصی‌اند و لازم نیست همیشه اعمال شوند.';
  }

  function applyPreferencesToComposer() {
    if (!localState.enabled) {
      showToast('ابتدا فضای شخصی را فعال کن.');
      return;
    }
    const context = buildPreferenceContext(localState.preferences);
    if (!context) {
      showToast('هنوز ترجیحی ذخیره نکرده‌ای.');
      return;
    }
    const current = input.value.trim();
    input.value = current ? current + '\n\n' + context : context;
    input.dispatchEvent(new Event('input'));
    input.focus();
    showToast('ترجیحات به متن پیام اضافه شد؛ پیش از ارسال می‌توانی ویرایشش کنی.');
  }

  function saveLocalIdea(value) {
    if (!localState.enabled) {
      showToast('برای ذخیره ایده، ابتدا ذخیره‌سازی محلی را فعال کن.');
      return;
    }
    const idea = String(value || '').trim().slice(0, 4000);
    if (!idea) return;
    const previous = localState.saved.slice();
    const selectedCollection = collectionFilter.value;
    localState.saved.unshift({
      id: (typeof crypto !== 'undefined' && crypto.randomUUID) ? crypto.randomUUID() : String(Date.now()),
      content: idea,
      savedAt: new Date().toISOString(),
      collectionId: localState.collections.some(item => item.id === selectedCollection) ? selectedCollection : ''
    });
    localState.saved = localState.saved.slice(0, 50);
    if (persistLocalData()) {
      renderCollections();
      renderSavedIdeas();
      showToast('ایده به فضای شخصی اضافه شد.');
    } else {
      localState.saved = previous;
    }
  }

  function clearLocalStorage() {
    try {
      localStorage.removeItem(LOCAL_DATA_KEY);
      localStorage.removeItem(LOCAL_CONSENT_KEY);
      return true;
    } catch {
      showToast('پاک‌سازی خودکار کامل نشد؛ داده‌ها هنوز فعال نگه داشته شدند. تنظیمات ذخیره‌سازی مرورگر را بررسی کن.');
      return false;
    }
  }

  function setLocalConsent(enabled) {
    if (enabled) {
      try {
        localStorage.setItem(LOCAL_CONSENT_KEY, 'true');
        localState.enabled = true;
        loadLocalData();
        localWorkspace.hidden = false;
        historyConsent.checked = localState.historyEnabled;
        historyPanel.hidden = !localState.historyEnabled;
        renderPreferences();
        renderCollections();
        renderSavedIdeas();
        renderHistory();
        renderRoutines();
        scheduleRoutineReminders();
        showToast('فضای شخصی محلی فعال شد.');
      } catch {
        localConsent.checked = false;
        showToast('ذخیره‌سازی محلی در این مرورگر در دسترس نیست.');
      }
      return;
    }
    if (localState.enabled && !window.confirm('ذخیره‌سازی محلی غیرفعال شود و داده‌های BUTY این دستگاه پاک شوند؟')) {
      localConsent.checked = true;
      return;
    }
    if (!clearLocalStorage()) {
      localConsent.checked = true;
      return;
    }
    localState.enabled = false;
    Object.assign(localState, emptyLocalData());
    state.activeHistoryId = null;
    historyConsent.checked = false;
    historyPanel.hidden = true;
    localWorkspace.hidden = true;
    renderPreferences();
    renderCollections();
    renderSavedIdeas();
    renderHistory();
    renderRoutines();
    scheduleRoutineReminders();
    showToast('ذخیره‌سازی محلی غیرفعال شد.');
  }

  function exportLocalData() {
    if (!localState.enabled) return;
    let url = '';
    try {
      const blob = new Blob([JSON.stringify({
        version: 4,
        exportedAt: new Date().toISOString(),
        preferences: localState.preferences,
        saved: localState.saved,
        collections: localState.collections,
        routines: localState.routines,
        historyEnabled: localState.historyEnabled,
        history: localState.historyEnabled ? localState.history : []
      }, null, 2)], { type: 'application/json' });
      url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'my-buty-data.json';
      link.click();
      showToast('خروجی داده‌ها آماده شد.');
    } catch {
      showToast('ساخت فایل خروجی ممکن نشد؛ دوباره تلاش کن.');
    } finally {
      if (url) setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
  }

  function deleteLocalData() {
    if (!window.confirm('همه ترجیحات، مجموعه‌ها، برنامه‌ها، ایده‌ها و گفتگوهای ذخیره‌شده BUTY از این دستگاه پاک شوند؟')) return;
    if (!clearLocalStorage()) return;
    localState.enabled = false;
    Object.assign(localState, emptyLocalData());
    state.activeHistoryId = null;
    localConsent.checked = false;
    historyConsent.checked = false;
    historyPanel.hidden = true;
    localWorkspace.hidden = true;
    renderPreferences();
    renderCollections();
    renderSavedIdeas();
    renderHistory();
    renderRoutines();
    scheduleRoutineReminders();
    showToast('داده‌های محلی پاک شدند.');
  }

  function initLocalWorkspace() {
    try {
      localState.enabled = localStorage.getItem(LOCAL_CONSENT_KEY) === 'true';
      localConsent.checked = localState.enabled;
      localWorkspace.hidden = !localState.enabled;
      if (localState.enabled) loadLocalData();
      historyConsent.checked = localState.historyEnabled;
      historyPanel.hidden = !localState.historyEnabled;
      renderPreferences();
      renderCollections();
      renderSavedIdeas();
      renderHistory();
      renderRoutines();
      scheduleRoutineReminders();
    } catch {
      localState.enabled = false;
      localConsent.checked = false;
      localWorkspace.hidden = true;
    }
  }

  function selectMode(mode) {
    if (!Object.prototype.hasOwnProperty.call(STUDIOS, mode)) return;
    state.mode = mode;
    const studio = STUDIOS[mode];
    studioTitle.textContent = studio.title;
    studioDescription.textContent = studio.description;
    studioDetailsLabel.textContent = studio.label;
    studioDetails.placeholder = studio.placeholder;
    const productMode = mode === 'products';
    const makeupMode = mode === 'makeup';
    const nailMode = mode === 'nails';
    const skinMode = mode === 'skin';
    const hairMode = mode === 'hair';
    const styleMode = mode === 'style';
    const fragranceMode = mode === 'fragrance';
    productComparePanel.hidden = mode !== 'products';
    makeupPanel.hidden = mode !== 'makeup';
    nailPanel.hidden = mode !== 'nails';
    skinPanel.hidden = mode !== 'skin';
    hairPanel.hidden = mode !== 'hair';
    stylePanel.hidden = mode !== 'style';
    fragrancePanel.hidden = mode !== 'fragrance';
    studioDetailsLabel.hidden = productMode || makeupMode || nailMode || skinMode || hairMode || styleMode || fragranceMode;
    studioDetails.hidden = productMode || makeupMode || nailMode || skinMode || hairMode || styleMode || fragranceMode;
    studioSubmit.firstChild.textContent = productMode ? 'مقایسه ترکیبات ' : (makeupMode ? 'ساخت ایده آرایش ' : (nailMode ? 'ساخت ایده ناخن ' : (skinMode ? 'ساخت راهنمای مراقبت ' : (hairMode ? 'ساخت راهنمای مو ' : (styleMode ? 'ساخت ایده استایل ' : (fragranceMode ? 'ساخت راهنمای رایحه ' : 'ساخت راهنما '))))));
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

  function initRevealAnimations() {
    const targets = document.querySelectorAll('.buty-hero, .buty-workspace, .buty-vision, .buty-tools, .buty-learn, .buty-my-space, .buty-help');
    if (!targets.length) return;
    if (!('IntersectionObserver' in window)) {
      targets.forEach(element => element.classList.add('buty-reveal', 'is-visible'));
      return;
    }
    const observer = new IntersectionObserver((entries, currentObserver) => {
      entries.forEach(entry => {
        if (!entry.isIntersecting) return;
        entry.target.classList.add('is-visible');
        currentObserver.unobserve(entry.target);
      });
    }, { threshold: 0.08, rootMargin: '0px 0px -28px 0px' });
    targets.forEach((element, index) => {
      element.classList.add('buty-reveal');
      element.style.setProperty('--buty-reveal-delay', Math.min(index * 55, 220) + 'ms');
      observer.observe(element);
    });
  }

  async function checkSession() {
    const wasAuthenticated = state.authenticated;
    let data;
    try {
      const response = await fetch('/api/auth/me', { method: 'GET', credentials: 'include', cache: 'no-store' });
      if (!response.ok) throw new Error('SESSION_CHECK_FAILED');
      data = await response.json();
    } catch {
      state.authenticated = false;
      sessionState.textContent = 'بررسی نشست انجام نشد؛ اتصال اینترنت را بررسی کن.';
      chatCard.hidden = true;
      loginNotice.hidden = false;
      return;
    }

    state.authenticated = data?.authenticated === true;
    if (!state.authenticated) {
      if (wasAuthenticated || state.conversation.length) {
        clearConversation();
        resetStudio();
      }
      sessionState.textContent = 'در حال انتقال به ورود یا ثبت‌نام…';
      window.location.replace('/account/?next=' + encodeURIComponent('/buty/'));
      return;
    }

    sessionState.textContent = 'حساب Redlighte متصل است';
    chatCard.hidden = false;
    loginNotice.hidden = true;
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
    state.activeController = controller;
    state.stopRequested = false;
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
      if (state.conversation.length > 16) state.conversation = state.conversation.slice(-16);
      saveCurrentConversation();
      pending.querySelector('p').textContent = answer;
      pending.classList.remove('buty-message-pending');
      addMessageActions(pending, { copy: true, save: true });
    } catch (error) {
      pending.querySelector('p').textContent = error?.name === 'AbortError'
        ? (state.stopRequested ? 'پاسخ را متوقف کردی. می‌تونی دوباره تلاش کنی.' : 'زمان پاسخ‌گویی تمام شد. می‌تونی دوباره تلاش کنی.')
        : (error.message || 'ارتباط با BUTY برقرار نشد. دوباره تلاش کن.');
      pending.classList.remove('buty-message-pending');
      pending.classList.add('buty-message-error');
      if (state.stopRequested) saveCurrentConversation();
      addMessageActions(pending, { retry: () => requestAnswer(pending, mode) });
    } finally {
      clearTimeout(timeout);
      state.activeController = null;
      setSending(false);
      if (state.authenticated) input.focus();
    }
  }

  function stopAnswer() {
    if (!state.sending || !state.activeController) return;
    state.stopRequested = true;
    state.activeController.abort();
  }

  function sendMessage(value, displayValue) {
    const message = String(value || '').trim();
    if (!message || state.sending || !state.authenticated) return;
    state.conversation.push({ role: 'user', content: message });
    if (state.conversation.length > 16) state.conversation = state.conversation.slice(-16);
    saveCurrentConversation();
    const userMessage = appendMessage('user', displayValue || message, state.conversation.length - 1);
    addMessageActions(userMessage, { edit: true });
    input.value = '';
    count.textContent = '۰ / ۶۰۰۰';
    const pending = appendMessage('assistant', 'دارم به پرسشت فکر می‌کنم…');
    pending.classList.add('buty-message-pending');
    requestAnswer(pending, state.mode);
  }

  function buildFragranceStudioPrompt(preferences) {
    const familyLabels = {
      fresh: 'تازه و مرکباتی',
      floral: 'گلی',
      woody: 'چوبی',
      sweet: 'شیرین و گرم',
      soft: 'ملایم و تمیز',
      spicy: 'ادویه‌ای'
    };
    const intensityLabels = { light: 'ملایم', moderate: 'متوسط', open: 'بدون ترجیح مشخص' };
    const occasionLabels = {
      everyday: 'روزمره',
      event: 'مهمانی یا مناسبت',
      warm: 'هوای گرم',
      cool: 'هوای خنک'
    };
    const details = [];
    if (familyLabels[preferences.family]) details.push('خانواده بویایی: ' + familyLabels[preferences.family]);
    if (intensityLabels[preferences.intensity]) details.push('شدت دلخواه: ' + intensityLabels[preferences.intensity]);
    if (occasionLabels[preferences.occasion]) details.push('موقعیت: ' + occasionLabels[preferences.occasion]);
    if (preferences.notes) details.push('نت‌ها یا توصیف‌های دلخواه: ' + preferences.notes);
    const context = details.length ? details.join('؛ ') : 'خانواده‌های بویایی را به زبان ساده معرفی کن.';
    return buildStudioPrompt('fragrance', context) +
      '\nانتخاب رایحه کاملاً شخصی است؛ بدون فشار برای خرید یا ادعای قطعی درباره ماندگاری و پخش بو توضیح بده.';
  }

  function buildStyleStudioPrompt(preferences) {
    const occasionLabels = {
      everyday: 'روزمره',
      school: 'مدرسه یا دانشگاه',
      casual: 'دورهمی دوستانه',
      event: 'مهمانی یا مناسبت',
      formal: 'موقعیت رسمی'
    };
    const moodLabels = {
      casual: 'راحت و روزمره',
      classic: 'کلاسیک',
      minimal: 'مینیمال',
      colorful: 'رنگی و شاد',
      creative: 'خلاقانه'
    };
    const details = [];
    if (occasionLabels[preferences.occasion]) details.push('موقعیت: ' + occasionLabels[preferences.occasion]);
    if (moodLabels[preferences.mood]) details.push('حال‌وهوا: ' + moodLabels[preferences.mood]);
    if (preferences.colors) details.push('رنگ‌های دلخواه: ' + preferences.colors);
    if (preferences.items) details.push('لباس‌ها و اکسسوری‌های در دسترس: ' + preferences.items);
    const context = details.length ? details.join('؛ ') : 'چند ترکیب رنگ و ایده پوشش ساده پیشنهاد بده.';
    return buildStudioPrompt('style', context) +
      '\nایده‌ها را بر اساس سلیقه، موقعیت و اقلام در دسترس ارائه بده؛ بدون قضاوت اندام، سایز یا ظاهر و بدون تحمیل استاندارد پوشش.';
  }

  function buildHairStudioPrompt(preferences) {
    const lengthLabels = { short: 'کوتاه', medium: 'متوسط', long: 'بلند' };
    const textureLabels = { straight: 'صاف', wavy: 'موج‌دار', curly: 'فر', coily: 'فر ریز و متراکم' };
    const goalLabels = {
      everyday: 'مدل ساده روزمره',
      event: 'مدل برای مناسبت',
      care: 'اصول مراقبت عمومی',
      heatfree: 'حالت‌دهی بدون حرارت'
    };
    const details = [];
    if (lengthLabels[preferences.length]) details.push('طول مو: ' + lengthLabels[preferences.length]);
    if (textureLabels[preferences.texture]) details.push('بافت مو: ' + textureLabels[preferences.texture]);
    if (goalLabels[preferences.goal]) details.push('هدف: ' + goalLabels[preferences.goal]);
    if (preferences.tools) details.push('ابزار و محصولات در دسترس: ' + preferences.tools);
    const context = details.length ? details.join('؛ ') : 'چند ایده ساده برای مراقبت و حالت‌دهی پیشنهاد بده.';
    return buildStudioPrompt('hair', context) +
      '\nراهنمایی عمومی و غیرپزشکی بده؛ بدون تشخیص ریزش یا مشکل پزشکی و بدون تجویز درمان. روش‌های ملایم و در صورت امکان بدون حرارت را در اولویت قرار بده.';
  }

  function buildSkinCarePrompt(preferences) {
    const focusLabels = {
      basic: 'اصول پایه مراقبت',
      morning: 'ترتیب محصولات در صبح',
      evening: 'ترتیب محصولات در شب',
      labels: 'شناخت برچسب و ترکیبات',
      sun: 'اطلاعات عمومی محافظت در برابر آفتاب'
    };
    const routineLabels = {
      minimal: 'تا حد ممکن ساده',
      basic: 'چند مرحله پایه',
      explain: 'توضیح مرحله‌به‌مرحله'
    };
    const details = [];
    if (focusLabels[preferences.focus]) details.push('موضوع: ' + focusLabels[preferences.focus]);
    if (routineLabels[preferences.routine]) details.push('سبک توضیح: ' + routineLabels[preferences.routine]);
    if (preferences.products) details.push('محصولات مورد پرسش: ' + preferences.products);
    const context = details.length ? details.join('؛ ') : 'اصول پایه و عمومی مراقبت را توضیح بده.';
    return buildStudioPrompt('skin', context) +
      '\nفقط اطلاعات عمومی و ملایم بده؛ بدون تشخیص بیماری، تجویز دارو یا برنامه درمانی. از رتبه‌بندی ظاهر یا وعده نتیجه قطعی پرهیز کن. اگر کاربر نگرانی ماندگار یا ناراحت‌کننده مطرح کرد، او را به گفت‌وگو با بزرگسال مورد اعتماد و متخصص سلامت ارجاع بده.';
  }

  function buildNailStudioPrompt(preferences) {
    const occasionLabels = {
      everyday: 'روزمره',
      event: 'مهمانی یا دورهمی',
      formal: 'موقعیت رسمی',
      seasonal: 'حال‌وهوای فصلی'
    };
    const styleLabels = {
      minimal: 'مینیمال',
      french: 'فرنچ',
      floral: 'گل‌دار',
      geometric: 'هندسی',
      abstract: 'انتزاعی',
      playful: 'فانتزی و بازیگوش'
    };
    const details = [];
    if (occasionLabels[preferences.occasion]) details.push('موقعیت: ' + occasionLabels[preferences.occasion]);
    if (styleLabels[preferences.style]) details.push('سبک طراحی: ' + styleLabels[preferences.style]);
    if (preferences.palette) details.push('رنگ‌های دلخواه: ' + preferences.palette);
    if (preferences.details) details.push('جزئیات: ' + preferences.details);
    const context = details.length ? details.join('؛ ') : 'چند ایده ساده برای شروع پیشنهاد بده.';
    return buildStudioPrompt('nails', context) +
      '\nبدون تحمیل طول یا فرم خاص ناخن، با توجه به راحتی و ترجیح کاربر پیشنهاد بده. نکات بهداشت ابزار ناخن و توقف استفاده از محصول در صورت ناراحتی را یادآوری کن؛ تشخیص پزشکی نده.';
  }

  function buildMakeupStudioPrompt(preferences) {
    const occasionLabels = {
      everyday: 'روزمره',
      event: 'مهمانی یا دورهمی',
      formal: 'موقعیت رسمی',
      creative: 'ایده هنری و خلاقانه'
    };
    const moodLabels = {
      simple: 'ساده و ملایم',
      classic: 'کلاسیک',
      colorful: 'رنگی و شاد',
      creative: 'خلاقانه'
    };
    const details = [];
    if (occasionLabels[preferences.occasion]) details.push('موقعیت: ' + occasionLabels[preferences.occasion]);
    if (moodLabels[preferences.mood]) details.push('حال‌وهوا: ' + moodLabels[preferences.mood]);
    if (preferences.palette) details.push('رنگ‌های دلخواه: ' + preferences.palette);
    if (preferences.products) details.push('محصولات در دسترس: ' + preferences.products);
    const context = details.length ? details.join('؛ ') : 'یک ایده ساده و قابل شروع پیشنهاد بده.';
    return buildStudioPrompt('makeup', context) +
      '\nراهنمایی را بدون قضاوت یا تحمیل معیار زیبایی ارائه بده؛ گزینه‌های ساده و اختیاری را توضیح بده و نکات بهداشت ابزار و پاک‌کردن آرایش را هم یادآوری کن.';
  }

  function buildProductComparisonPrompt(first, second) {
    const firstList = String(first || '').trim().slice(0, 2500);
    const secondList = String(second || '').trim().slice(0, 2500);
    const details = 'فهرست ترکیبات واردشده توسط خود کاربر:\nمحصول اول:\n' + firstList +
      (secondList ? '\nمحصول دوم:\n' + secondList : '\nفقط فهرست محصول اول ارائه شده است؛ آن را به زبان ساده توضیح بده.');
    return buildStudioPrompt('products', details) +
      '\nفقط درباره مواردی که در متن دیده می‌شوند توضیح بده؛ درباره ایمنی قطعی یا اثربخشی پزشکی نتیجه‌گیری نکن.';
  }

  function buildStudioPrompt(mode, details) {
    const studio = STUDIOS[mode] || STUDIOS.general;
    const extra = details.trim() || 'یک راهنمای ساده و قابل شروع پیشنهاد بده و اگر لازم است فقط یک سؤال کوتاه بپرس.';
    return studio.prompt + '\nجزئیات انتخابی من: ' + extra +
      '\nپاسخ را به فارسی روان، مرحله‌ای و بدون قضاوت ارائه بده؛ گزینه‌های ساده و ملایم را در اولویت بگذار.';
  }

  stopButton.addEventListener('click', stopAnswer);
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
    if (state.mode === 'fragrance') {
      const preferences = {
        family: $('#butyFragranceFamily').value,
        intensity: $('#butyFragranceIntensity').value,
        occasion: $('#butyFragranceOccasion').value,
        notes: $('#butyFragranceNotes').value.trim().slice(0, 180)
      };
      sendMessage(buildFragranceStudioPrompt(preferences), 'درخواست راهنمای رایحه');
      $('#butyFragranceFamily').value = '';
      $('#butyFragranceIntensity').value = 'light';
      $('#butyFragranceOccasion').value = '';
      $('#butyFragranceNotes').value = '';
      return;
    }
    if (state.mode === 'style') {
      const preferences = {
        occasion: $('#butyStyleOccasion').value,
        mood: $('#butyStyleMood').value,
        colors: $('#butyStyleColors').value.trim().slice(0, 140),
        items: $('#butyStyleItems').value.trim().slice(0, 400)
      };
      sendMessage(buildStyleStudioPrompt(preferences), 'درخواست ایده استایل و رنگ');
      $('#butyStyleOccasion').value = '';
      $('#butyStyleMood').value = '';
      $('#butyStyleColors').value = '';
      $('#butyStyleItems').value = '';
      return;
    }
    if (state.mode === 'hair') {
      const preferences = {
        length: $('#butyHairLength').value,
        texture: $('#butyHairTexture').value,
        goal: $('#butyHairGoal').value,
        tools: $('#butyHairTools').value.trim().slice(0, 250)
      };
      sendMessage(buildHairStudioPrompt(preferences), 'درخواست راهنمای مو');
      $('#butyHairLength').value = '';
      $('#butyHairTexture').value = '';
      $('#butyHairGoal').value = 'everyday';
      $('#butyHairTools').value = '';
      return;
    }
    if (state.mode === 'skin') {
      const preferences = {
        focus: $('#butySkinFocus').value,
        routine: $('#butySkinRoutine').value,
        products: $('#butySkinProducts').value.trim().slice(0, 300)
      };
      sendMessage(buildSkinCarePrompt(preferences), 'درخواست راهنمای عمومی مراقبت پوست');
      $('#butySkinFocus').value = '';
      $('#butySkinRoutine').value = 'minimal';
      $('#butySkinProducts').value = '';
      return;
    }
    if (state.mode === 'nails') {
      const preferences = {
        occasion: $('#butyNailOccasion').value,
        style: $('#butyNailStyle').value,
        palette: $('#butyNailPalette').value.trim().slice(0, 120),
        details: $('#butyNailDetails').value.trim().slice(0, 300)
      };
      sendMessage(buildNailStudioPrompt(preferences), 'درخواست ایده طراحی ناخن');
      $('#butyNailOccasion').value = '';
      $('#butyNailStyle').value = '';
      $('#butyNailPalette').value = '';
      $('#butyNailDetails').value = '';
      return;
    }
    if (state.mode === 'makeup') {
      const preferences = {
        occasion: $('#butyMakeupOccasion').value,
        mood: $('#butyMakeupMood').value,
        palette: $('#butyMakeupPalette').value.trim().slice(0, 120),
        products: $('#butyMakeupProducts').value.trim().slice(0, 250)
      };
      sendMessage(buildMakeupStudioPrompt(preferences), 'درخواست ایده آرایش شخصی');
      $('#butyMakeupOccasion').value = '';
      $('#butyMakeupMood').value = '';
      $('#butyMakeupPalette').value = '';
      $('#butyMakeupProducts').value = '';
      return;
    }
    if (state.mode === 'products') {
      const first = productA.value;
      const second = productB.value;
      if (!first.trim()) {
        showToast('ابتدا فهرست ترکیبات محصول اول را وارد کن.');
        productA.focus();
        return;
      }
      sendMessage(buildProductComparisonPrompt(first, second), second.trim() ? 'مقایسه دو فهرست ترکیبات' : 'توضیح فهرست ترکیبات');
      productA.value = '';
      productB.value = '';
      return;
    }
    const details = studioDetails.value.trim();
    const prompt = buildStudioPrompt(state.mode, details);
    sendMessage(prompt, details || 'یک راهنمای شروع برای من آماده کن.');
    studioDetails.value = '';
  });

  function initLearnBookmarks() {
    document.querySelectorAll('[data-buty-save-guide]').forEach(button => {
      button.addEventListener('click', () => {
        const card = button.closest('[data-buty-lesson]');
        const title = card?.querySelector('h3')?.textContent?.trim() || '';
        const body = card?.querySelector('p')?.textContent?.trim() || '';
        if (!title || !body) {
          showToast('ذخیره این راهنما در دسترس نیست.');
          return;
        }
        saveLocalIdea(title + '\n' + body);
      });
    });
  }

  function buildSupportReport() {
    const issue = supportIssue.value.trim().slice(0, 1000);
    if (issue.length < 8) {
      showToast('برای گزارش، دست‌کم چند کلمه درباره مشکل بنویس.');
      supportIssue.focus();
      return;
    }
    supportReport.value = [
      'REDLIGHTE BUTY — گزارش مشکل',
      'نسخه رابط: 2026-12-09',
      '',
      'شرح مشکل:',
      issue,
      '',
      'این گزارش به‌صورت دستی ساخته شده است؛ تاریخچه گفتگو، تصویر و اطلاعات حساب در آن درج نشده‌اند.'
    ].join('\n');
    supportOutput.hidden = false;
    showToast('گزارش آماده شد؛ پیش از ارسال آن را بررسی کن.');
  }

  async function copySupportReport() {
    if (!supportReport.value.trim()) return;
    try {
      await navigator.clipboard.writeText(supportReport.value);
      showToast('گزارش کپی شد.');
    } catch {
      supportReport.focus();
      supportReport.select();
      showToast('کپی خودکار در دسترس نیست؛ متن انتخاب شد تا دستی کپی کنی.');
    }
  }

  function filterLearnCards() {
    const query = $('#butyLearnSearch').value.trim().toLocaleLowerCase('fa-IR');
    const activeFilter = document.querySelector('[data-buty-filter][aria-pressed="true"]')?.dataset.butyFilter || 'all';
    const activeLevel = document.querySelector('[data-buty-level-filter][aria-pressed="true"]')?.dataset.butyLevelFilter || 'all';
    let visible = 0;
    document.querySelectorAll('[data-buty-lesson]').forEach(card => {
      const matchesCategory = activeFilter === 'all' || card.dataset.butyCategory === activeFilter;
      const matchesLevel = activeLevel === 'all' || card.dataset.butyLevel === activeLevel;
      const matchesQuery = !query || card.textContent.toLocaleLowerCase('fa-IR').includes(query);
      card.hidden = !(matchesCategory && matchesLevel && matchesQuery);
      if (!card.hidden) visible++;
    });
    $('#butyLearnEmpty').hidden = visible > 0;
    const count = $('#butyLearnCount');
    if (count) count.textContent = visible.toLocaleString('fa-IR') + ' راهنما';
  }

  $('#butyLearnSearch').addEventListener('input', filterLearnCards);
  initLearnBookmarks();
  document.querySelectorAll('[data-buty-filter]').forEach(button => {
    button.addEventListener('click', () => {
      document.querySelectorAll('[data-buty-filter]').forEach(item => item.setAttribute('aria-pressed', String(item === button)));
      filterLearnCards();
    });
  });
  document.querySelectorAll('[data-buty-level-filter]').forEach(button => {
    button.addEventListener('click', () => {
      document.querySelectorAll('[data-buty-level-filter]').forEach(item => item.setAttribute('aria-pressed', String(item === button)));
      filterLearnCards();
    });
  });

  newChatButton.addEventListener('click', startNewChat);
  localConsent.addEventListener('change', () => setLocalConsent(localConsent.checked));
  historyConsent.addEventListener('change', () => setHistoryConsent(historyConsent.checked));
  historySearch.addEventListener('input', renderHistory);
  historyFilter.addEventListener('change', renderHistory);
  preferencesForm.addEventListener('submit', saveLocalPreferences);
  collectionForm.addEventListener('submit', createCollection);
  collectionFilter.addEventListener('change', renderSavedIdeas);
  routineForm.addEventListener('submit', createRoutine);
  routineNotifications.addEventListener('click', requestRoutineNotifications);
  supportForm.addEventListener('submit', event => {
    event.preventDefault();
    buildSupportReport();
  });
  supportCopy.addEventListener('click', copySupportReport);
  $('#butyExportLocalData').addEventListener('click', exportLocalData);
  $('#butyDeleteLocalData').addEventListener('click', deleteLocalData);
  $('#butyUsePreferences').addEventListener('click', applyPreferencesToComposer);
  initLocalWorkspace();
  initRevealAnimations();
  checkSession();
})();