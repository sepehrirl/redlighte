import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const read = path => fs.readFileSync(new URL('../' + path, import.meta.url), 'utf8');

test('BUTY has a dedicated static page and namespaced assets', () => {
  const html = read('buty/index.html');
  assert.match(html, /href="\/buty\/buty\.css(?:\?[^"]*)?"/);
  assert.match(html, /src="\/buty\/buty\.js(?:\?[^"]*)?"/);
  assert.match(html, /id="butyComposer"/);
  assert.match(html, /id="butyMessages"/);
  assert.match(html, /lang="fa"/);
});

test('BUTY frontend verifies the shared Redlighte session and uses its namespaced API', () => {
  const source = read('buty/buty.js');
  assert.match(source, /fetch\('\/api\/auth\/me'/);
  assert.match(source, /window\.location\.replace\('\/account\/\?next=' \+ encodeURIComponent\(returnPath/);
  assert.match(source, /credentials:\s*'include'/);
  assert.match(source, /\/api\/buty\/chat/);
  assert.match(read('buty/index.html'), /href="\/account\//);
  assert.doesNotMatch(source, /sessionStorage/);
  assert.match(source, /new AbortController\(\)/);
  assert.match(source, /setTimeout\(/);
  assert.match(source, /AbortError/);
  assert.doesNotThrow(() => new vm.Script(source));
});

test('BUTY styles are namespaced and responsive', () => {
  const css = read('buty/buty.css');
  assert.match(css, /\.buty-/);
  assert.match(css, /@media\s*\(max-width:/);
  assert.match(css, /prefers-reduced-motion/);
});

test('BUTY app shell exposes accessible desktop and mobile navigation', () => {
  const html = read('buty/index.html');
  assert.match(html, /class="buty-skip-link"/);
  assert.match(html, /aria-label="ناوبری اصلی"/);
  assert.match(html, /class="buty-bottom-nav"/);
  assert.match(html, /aria-current="page"/);
  assert.match(html, /href="#buty-tools"/);
  assert.match(html, /href="#buty-vision"/);
  assert.match(html, /href="#buty-learn"/);
  assert.match(html, /class="[^"]*buty-app-shell[^"]*"/);
});

test('BUTY design tokens and controls include responsive, focus, and dark-mode foundations', () => {
  const css = read('buty/buty.css');
  for (const token of ['--buty-brand-700', '--buty-brand-600', '--buty-bg', '--buty-surface', '--buty-text', '--buty-border', '--buty-focus', '--buty-space-4']) {
    assert.ok(css.includes(token), `missing design token: ${token}`);
  }
  assert.match(css, /:focus-visible/);
  assert.match(css, /@media\s*\(max-width:\s*320px\)/);
  assert.match(css, /prefers-color-scheme:\s*dark/);
  assert.match(css, /prefers-reduced-motion/);
});

test('Worker routes only BUTY paths to the dedicated page and handler', () => {
  const worker = read('worker/index.js');
  assert.match(worker, /import\s+\{\s*handleButy\s*\}\s+from\s+'\.\/buty\.mjs'/);
  assert.match(worker, /import\s+core,\s*\{\s*readSession\s*\}\s+from\s+'\.\/index-core\.js'/);
  assert.match(worker, /url\.pathname===['"]\/buty['"]\s*\|\|\s*url\.pathname===['"]\/buty\/['"]/);
  assert.match(worker, /url\.pathname\.startsWith\(['"]\/api\/buty\/['"]\)/);
  assert.match(worker, /handleButy\(request,env,readSession\)/);
});


test('BUTY exposes real, accessible daily studio actions instead of disabled placeholders', () => {
  const html = read('buty/index.html');
  for (const mode of ['makeup', 'nails', 'skin', 'hair', 'style', 'fragrance', 'products']) {
    assert.match(html, new RegExp('data-buty-mode="' + mode + '"'));
  }
  assert.doesNotMatch(html, /buty-tool-card[^>]*aria-disabled="true"/);
  assert.match(html, /id="butyStudioForm"/);
  assert.match(html, /for="butyStudioDetails"/);
  assert.match(html, /id="butyNewChat"/);
});

test('BUTY client sends in-memory multi-turn context and supports studio switching', () => {
  const source = read('buty/buty.js');
  assert.match(source, /conversation:\s*\[\]/);
  assert.match(source, /messages:\s*getConversationContext\(\)/);
  assert.match(source, /requestAnswer\(pending, state\.mode\)/);
  assert.match(source, /data-buty-mode/);
  assert.match(source, /butyNewChat/);
  assert.match(source, /retry/);
  assert.match(source, /clipboard/);
  assert.doesNotMatch(source, /sessionStorage/);
});

test('BUTY discloses Cloudflare image processing and local-only preference storage', () => {
  const html = read('buty/index.html');
  assert.match(html, /گفت‌وگو متنی است؛ تحلیل تصویر با مدل بینایی Cloudflare انجام می‌شود/);
  assert.match(html, /برای تحلیل، تصویر فشرده‌شده به Cloudflare Workers AI ارسال می‌شود/);
  assert.match(html, /در فضای شخصی یا تاریخچهٔ BUTY ذخیره نمی‌شوند/);
  assert.match(html, /فقط برای همین گفت‌وگو/);
});


test('BUTY guided workflow maps every studio to a dedicated prompt and optional detail input', () => {
  const source = read('buty/buty.js');
  for (const mode of ['general', 'makeup', 'nails', 'skin', 'hair', 'style', 'fragrance', 'products']) {
    assert.match(source, new RegExp('^    ' + mode + ':', 'm'));
  }
  assert.match(source, /function buildStudioPrompt\(mode, details\)/);
  assert.match(source, /جزئیات انتخابی من/);
  assert.match(source, /studioForm\.addEventListener\('submit'/);
});


test('BUTY exposes dedicated style and fragrance studio choices', () => {
  const html = read('buty/index.html');
  assert.match(html, /data-buty-mode="style"/);
  assert.match(html, /data-buty-mode="fragrance"/);
  assert.match(html, /Style &amp; Color/);
  assert.match(html, /Fragrance Studio/);
});


test('BUTY local profile is opt-in, device-only, and excludes chat history', () => {
  const html = read('buty/index.html');
  const source = read('buty/buty.js');
  assert.match(html, /id="butyLocalConsent"/);
  assert.match(html, /id="butyLocalWorkspace" hidden/);
  assert.match(html, /ذخیره.*همین دستگاه/);
  assert.doesNotMatch(html, /id="butyLocalConsent"[^>]*checked/);
  assert.match(source, /function saveLocalPreferences\(/);
  assert.match(source, /function saveLocalIdea\(/);
  assert.match(source, /localStorage/);
  assert.match(source, /buty-local-v1/);
  assert.doesNotMatch(source, /localStorage\.setItem\([^,]+,\s*JSON\.stringify\(state\.conversation/);
  assert.match(html, /id="butyExportLocalData"/);
  assert.match(html, /id="butyDeleteLocalData"/);
  assert.match(html, /متن پیام‌ها برای پاسخ‌گویی به سرویس هوش مصنوعی ارسال می‌شود/);
  assert.match(html, /تصاویر انتخاب‌شده برای تحلیل به Cloudflare Workers AI ارسال می‌شوند/);
  assert.match(html, /در فضای شخصی یا تاریخچهٔ BUTY ذخیره نمی‌شوند/);
});


test('BUTY Discover contains searchable, filterable educational cards with authoritative sources', () => {
  const html = read('buty/index.html');
  const source = read('buty/buty.js');
  assert.match(html, /id="buty-learn"/);
  assert.match(html, /id="butyLearnSearch"/);
  assert.match(html, /data-buty-filter="skin"/);
  assert.match(html, /data-buty-filter="makeup"/);
  assert.match(html, /data-buty-lesson/);
  assert.match(html, /href="https:\/\/www\.aad\.org\//);
  assert.match(html, /href="https:\/\/www\.fda\.gov\//);
  assert.match(source, /function filterLearnCards\(/);
  assert.match(source, /data-buty-filter/);
});


test('BUTY Product Guide explains cosmetic labels without diagnosing or claiming verified safety', () => {
  const html = read('buty/index.html');
  const source = read('worker/buty.mjs');
  assert.match(html, /data-buty-mode="products"/);
  assert.match(html, /Product Guide/);
  assert.match(html, /فهرست ترکیبات/);
  assert.match(source, /STUDIO: PRODUCTS/);
  assert.match(source, /diagnos|تشخیص/i);
  assert.match(source, /qualified health professional/);
});


test('BUTY memory preferences enter the composer only after explicit user action', () => {
  const html = read('buty/index.html');
  const source = read('buty/buty.js');
  assert.match(html, /id="butyUsePreferences"/);
  assert.match(html, /ترجیحات[\s\S]*?به‌صورت خودکار ارسال نمی‌شود/);
  assert.match(source, /function buildPreferenceContext\(preferences\)/);
  assert.match(source, /function applyPreferencesToComposer\(\)/);
  const apply = source.match(/function applyPreferencesToComposer\(\) \{([\s\S]*?)\n  \}/)?.[1] || '';
  assert.match(apply, /input\.value\s*=/);
  assert.match(apply, /input\.dispatchEvent\(new Event\('input'\)\)/);
  assert.doesNotMatch(apply, /sendMessage|requestAnswer|fetch\(/);
  assert.match(source, /butyUsePreferences'\)\.addEventListener\('click', applyPreferencesToComposer/);
});


test('BUTY Product Guide accepts two separate user-provided ingredient lists for neutral comparison', () => {
  const html = read('buty/index.html');
  const source = read('buty/buty.js');
  assert.match(html, /id="butyProductComparePanel" hidden/);
  assert.match(html, /id="butyProductA"/);
  assert.match(html, /id="butyProductB"/);
  assert.match(html, /مقایسه فقط بر اساس فهرست‌هایی است که خودت وارد می‌کنی/);
  assert.match(source, /function buildProductComparisonPrompt\(first, second\)/);
  assert.match(source, /productComparePanel\.hidden = mode !== 'products'/);
  assert.match(source, /if \(state\.mode === 'products'\)/);
  assert.match(source, /if \(!first\.trim\(\)\)/);
  assert.match(source, /sendMessage\(buildProductComparisonPrompt\(first, second\)/);
  assert.match(source, /درباره ایمنی قطعی یا اثربخشی پزشکی نتیجه‌گیری نکن/);
});


test('BUTY Makeup Studio collects structured preferences before creating a tailored guide', () => {
  const html = read('buty/index.html');
  const source = read('buty/buty.js');
  assert.match(html, /id="butyMakeupPanel" hidden/);
  assert.match(html, /id="butyMakeupOccasion"/);
  assert.match(html, /id="butyMakeupMood"/);
  assert.match(html, /id="butyMakeupPalette"/);
  assert.match(html, /id="butyMakeupProducts"/);
  assert.match(source, /function buildMakeupStudioPrompt\(preferences\)/);
  assert.match(source, /makeupPanel\.hidden = mode !== 'makeup'/);
  assert.match(source, /if \(state\.mode === 'makeup'\)/);
  assert.match(source, /buildMakeupStudioPrompt\(/);
  assert.match(source, /بدون قضاوت یا تحمیل معیار زیبایی/);
});


test('BUTY Nail Studio collects design preferences and includes hygiene-safe guidance', () => {
  const html = read('buty/index.html');
  const source = read('buty/buty.js');
  assert.match(html, /id="butyNailPanel" hidden/);
  assert.match(html, /id="butyNailOccasion"/);
  assert.match(html, /id="butyNailStyle"/);
  assert.match(html, /id="butyNailPalette"/);
  assert.match(html, /id="butyNailDetails"/);
  assert.match(source, /function buildNailStudioPrompt\(preferences\)/);
  assert.match(source, /nailPanel\.hidden = mode !== 'nails'/);
  assert.match(source, /if \(state\.mode === 'nails'\)/);
  assert.match(source, /بدون تحمیل طول یا فرم خاص ناخن/);
  assert.match(source, /بهداشت ابزار ناخن/);
});


test('BUTY Skin Care Studio stays educational and avoids diagnosis or treatment advice', () => {
  const html = read('buty/index.html');
  const source = read('buty/buty.js');
  assert.match(html, /id="butySkinPanel" hidden/);
  assert.match(html, /id="butySkinFocus"/);
  assert.match(html, /id="butySkinRoutine"/);
  assert.match(html, /id="butySkinProducts"/);
  assert.match(source, /function buildSkinCarePrompt\(preferences\)/);
  assert.match(source, /skinPanel\.hidden = mode !== 'skin'/);
  assert.match(source, /if \(state\.mode === 'skin'\)/);
  assert.match(source, /بدون تشخیص بیماری، تجویز دارو یا برنامه درمانی/);
  assert.match(source, /اطلاعات عمومی و ملایم/);
});


test('BUTY Hair Studio collects optional styling preferences without medical claims', () => {
  const html = read('buty/index.html');
  const source = read('buty/buty.js');
  assert.match(html, /id="butyHairPanel" hidden/);
  assert.match(html, /id="butyHairLength"/);
  assert.match(html, /id="butyHairTexture"/);
  assert.match(html, /id="butyHairGoal"/);
  assert.match(html, /id="butyHairTools"/);
  assert.match(source, /function buildHairStudioPrompt\(preferences\)/);
  assert.match(source, /hairPanel\.hidden = mode !== 'hair'/);
  assert.match(source, /if \(state\.mode === 'hair'\)/);
  assert.match(source, /بدون تشخیص ریزش یا مشکل پزشکی/);
});


test('BUTY Style & Color Studio bases outfit ideas on preference and available items, not body judgments', () => {
  const html = read('buty/index.html');
  const source = read('buty/buty.js');
  assert.match(html, /id="butyStylePanel" hidden/);
  assert.match(html, /id="butyStyleOccasion"/);
  assert.match(html, /id="butyStyleMood"/);
  assert.match(html, /id="butyStyleColors"/);
  assert.match(html, /id="butyStyleItems"/);
  assert.match(source, /function buildStyleStudioPrompt\(preferences\)/);
  assert.match(source, /stylePanel\.hidden = mode !== 'style'/);
  assert.match(source, /if \(state\.mode === 'style'\)/);
  assert.match(source, /بدون قضاوت اندام، سایز یا ظاهر/);
});


test('BUTY Fragrance Studio explains scent preferences without purchase pressure or certainty claims', () => {
  const html = read('buty/index.html');
  const source = read('buty/buty.js');
  assert.match(html, /id="butyFragrancePanel" hidden/);
  assert.match(html, /id="butyFragranceFamily"/);
  assert.match(html, /id="butyFragranceIntensity"/);
  assert.match(html, /id="butyFragranceOccasion"/);
  assert.match(html, /id="butyFragranceNotes"/);
  assert.match(source, /function buildFragranceStudioPrompt\(preferences\)/);
  assert.match(source, /fragrancePanel\.hidden = mode !== 'fragrance'/);
  assert.match(source, /if \(state\.mode === 'fragrance'\)/);
  assert.match(source, /بدون فشار برای خرید یا ادعای قطعی درباره ماندگاری و پخش بو/);
});


test('BUTY never reports local deletion or export as successful after a storage or download failure', () => {
  const source = read('buty/buty.js');
  const clear = source.match(/function clearLocalStorage\(\) \{([\s\S]*?)\n  \}/)?.[1] || '';
  const disable = source.match(/function setLocalConsent\(enabled\) \{([\s\S]*?)\n  \}/)?.[1] || '';
  const remove = source.match(/function deleteLocalData\(\) \{([\s\S]*?)\n  \}/)?.[1] || '';
  const exportData = source.match(/function exportLocalData\(\) \{([\s\S]*?)\n  \}/)?.[1] || '';
  assert.match(clear, /removeItem\(LOCAL_DATA_KEY\)[\s\S]*removeItem\(LOCAL_CONSENT_KEY\)/);
  assert.match(clear, /return true/);
  assert.match(clear, /return false/);
  assert.match(disable, /if \(!clearLocalStorage\(\)\)/);
  assert.match(disable, /localConsent\.checked = true/);
  assert.match(remove, /if \(!clearLocalStorage\(\)\) return/);
  assert.match(exportData, /try \{/);
  assert.match(exportData, /catch/);
  assert.match(exportData, /خروجی داده‌ها آماده شد/);
});


test('BUTY Discover supports topic filters and live text search', () => {
  const html = read('buty/index.html');
  const source = read('buty/buty.js');
  for (const category of ['all', 'makeup', 'nails', 'skin', 'hair', 'style', 'fragrance']) {
    assert.match(html, new RegExp('data-buty-filter="' + category + '"'));
  }
  assert.match(html, /id="butyLearnSearch"/);
  assert.match(html, /id="butyLearnEmpty" hidden/);
  assert.match(html, /id="butyLearnCount" role="status" aria-live="polite"/);
  assert.match(source, /count\.textContent = visible\.toLocaleString\('fa-IR'\)/);
  assert.match(html, /data-buty-lesson data-buty-category="makeup"/);
  assert.match(html, /data-buty-lesson data-buty-category="fragrance"/);
  assert.match(source, /function filterLearnCards\(\)/);
  assert.match(source, /const matchesCategory = activeFilter === 'all'/);
  assert.match(source, /const matchesQuery = !query/);
  assert.ok(source.includes('card.hidden = !(matchesCategory && matchesLevel && matchesQuery)'));
  assert.match(source, /setAttribute\('aria-pressed'/);
});


test('BUTY chat history is opt-in, local-only, and supports full conversation management', () => {
  const html = read('buty/index.html');
  const source = read('buty/buty.js');
  assert.match(html, /id="butyHistoryConsent"/);
  assert.match(html, /id="butyHistoryPanel"/);
  assert.match(html, /id="butyHistorySearch"/);
  assert.match(html, /id="butyHistoryList"/);
  assert.match(html, /id="butyHistoryConsent" type="checkbox"/);
  assert.match(html, /id="butyHistoryFilter"/);
  assert.match(source, /if \(chatCard\.hidden\)/);
  assert.match(source, /گفتگوهای ذخیره‌شده BUTY از این دستگاه پاک شوند/);
  assert.match(html, /پیش‌فرض خاموش/);
  assert.match(html, /فقط در مرورگر همین دستگاه/);
  for (const fn of ['saveCurrentConversation', 'renderHistory', 'openSavedConversation', 'renameSavedConversation', 'archiveSavedConversation', 'deleteSavedConversation']) {
    assert.match(source, new RegExp('function ' + fn + '\\('));
  }
  assert.match(source, /historyEnabled/);
  assert.match(source, /if \(enabled\) saveCurrentConversation\(\)/);
  assert.match(source, /const previousHistory = localState\.history/);
  assert.match(source, /state\.activeHistoryId = previousId/);
  assert.match(source, /const previousActiveId = state\.activeHistoryId/);
  assert.match(source, /history: localState\.historyEnabled/);
  assert.match(source, /messages: messagesToSave/);
  assert.match(source, /getConversationContext\(\)/);
  assert.match(source, /history\.slice\(0, 30\)/);
  assert.match(source, /slice\(-16\)/);
  assert.match(source, /historyEnabled: localState\.historyEnabled/);
  assert.match(source, /history: localState\.historyEnabled \? localState\.history/);
  assert.doesNotMatch(source, /\/api\/buty\/history/);
});


test('BUTY My Space supports local collections for organizing saved ideas', () => {
  const html = read('buty/index.html');
  const source = read('buty/buty.js');
  assert.match(html, /id="butyCollectionForm"/);
  assert.match(html, /id="butyCollectionName"/);
  assert.match(html, /id="butyCollectionFilter"/);
  assert.match(html, /id="butyCollectionList"/);
  for (const fn of ['createCollection', 'renderCollections', 'renameCollection', 'deleteCollection']) {
    assert.match(source, new RegExp('function ' + fn + '\\('));
  }
  assert.match(source, /collections: localState\.collections/);
  assert.match(source, /collectionId/);
  assert.match(source, /localState\.collections\.slice\(0, 20\)/);
  assert.ok(source.includes('collectionId: localState.collections.some'));
  assert.ok(source.includes('item.collectionId === id'));
  assert.match(source, /version: 4/);
  assert.match(html, /فقط در مرورگر همین دستگاه/);
});


test('BUTY My Space supports user-defined local routines with daily checklist state', () => {
  const html = read('buty/index.html');
  const source = read('buty/buty.js');
  assert.match(html, /id="butyRoutineForm"/);
  assert.match(html, /id="butyRoutineName"/);
  assert.match(html, /id="butyRoutineTiming"/);
  assert.match(html, /id="butyRoutineList"/);
  assert.match(html, /فقط وقتی BUTY در مرورگر باز است/);
  for (const fn of ['createRoutine', 'renderRoutines', 'addRoutineStep', 'toggleRoutineStep', 'deleteRoutine']) {
    assert.match(source, new RegExp('function ' + fn + '\\('));
  }
  assert.match(source, /routines: localState\.routines/);
  assert.match(source, /localState\.routines\.slice\(0, 10\)/);
  assert.ok(source.includes('.slice(0, 20).map(step => ({'));
  assert.match(source, /completedOn/);
  assert.match(source, /getRoutineDateKey\(\)/);
  assert.match(source, /version: 4/);
  assert.match(source, /completedOn = checked \? getRoutineDateKey\(\)/);
});


test('BUTY Discover filters guides by topic and learning level', () => {
  const html = read('buty/index.html');
  const source = read('buty/buty.js');
  for (const level of ['all', 'beginner', 'intermediate', 'advanced']) {
    assert.match(html, new RegExp('data-buty-level-filter="' + level + '"'));
  }
  assert.match(html, /data-buty-filter="products"/);
  assert.match(html, /data-buty-level="advanced"/);
  assert.match(source, /const activeLevel = document\.querySelector\('\[data-buty-level-filter/);
  assert.match(source, /const matchesLevel = activeLevel === 'all'/);
  assert.match(source, /matchesCategory && matchesLevel && matchesQuery/);
});


test('BUTY Discover guides can be bookmarked into My BUTY local collections', () => {
  const html = read('buty/index.html');
  const source = read('buty/buty.js');
  assert.match(html, /data-buty-save-guide/);
  assert.match(source, /function initLearnBookmarks\(\)/);
  assert.match(source, /saveLocalIdea\(title \+ '\\n' \+ body\)/);
  assert.match(source, /button\.closest\('\[data-buty-lesson\]'\)/);
  assert.match(source, /initLearnBookmarks\(\)/);
});


test('BUTY Help & Trust explains service limits and creates a privacy-safe manual issue report', () => {
  const html = read('buty/index.html');
  const source = read('buty/buty.js');
  assert.match(html, /id="butyHelp"/);
  assert.match(html, /id="butySupportIssue"/);
  assert.match(html, /id="butySupportReport"/);
  assert.match(html, /id="butySupportCopy"/);
  assert.match(html, /گزارش به‌صورت خودکار ارسال نمی‌شود/);
  assert.match(html, /Vision AI/);
  assert.match(html, /Color Lab/);
  assert.match(source, /function buildSupportReport\(\)/);
  assert.match(source, /function copySupportReport\(\)/);
  assert.match(source, /navigator\.clipboard\.writeText/);
  assert.doesNotMatch(source, /\/api\/buty\/support/);
  assert.match(html, /Community و BUTY Admin/);
  assert.match(html, /همگام‌سازی بین دستگاه‌ها/);
});


test('BUTY chat lets the user stop an in-flight response without confusing it with timeout', () => {
  const html = read('buty/index.html');
  const source = read('buty/buty.js');
  assert.match(html, /id="butyStopButton" type="button" hidden/);
  assert.match(source, /function stopAnswer\(\)/);
  assert.match(source, /state\.activeController = controller/);
  assert.match(source, /state\.stopRequested/);
  assert.match(source, /state\.activeController\.abort\(\)/);
  assert.match(source, /پاسخ را متوقف کردی/);
  assert.match(source, /stopButton\.addEventListener\('click', stopAnswer\)/);
});


test('BUTY chat supports editing a user message by branching from that point', () => {
  const source = read('buty/buty.js');
  assert.ok(source.includes('function editUserMessage(article)'));
  assert.match(source, /options\.edit/);
  assert.ok(source.includes('article.dataset.conversationIndex'));
  assert.match(source, /state\.conversation = state\.conversation\.slice\(0, index\)/);
  assert.match(source, /state\.activeHistoryId = null/);
  assert.match(source, /نسخه ذخیره‌شده قبلی در تاریخچه می‌ماند/);
});


test('BUTY routine reminders require explicit browser permission and only run while the page is open', () => {
  const html = read('buty/index.html');
  const source = read('buty/buty.js');
  assert.match(html, /id="butyRoutineNotifications"/);
  assert.match(html, /id="butyRoutineReminderStatus"/);
  assert.match(html, /فقط وقتی BUTY در مرورگر باز است/);
  assert.match(source, /function requestRoutineNotifications\(\)/);
  assert.match(source, /function scheduleRoutineReminders\(\)/);
  assert.match(source, /Notification\.requestPermission\(\)/);
  assert.match(source, /new Notification\(/);
  assert.match(source, /setInterval\(check, 60000\)/);
  assert.match(source, /reminderTime/);
  assert.match(source, /زمان برنامه شخصی‌ات رسیده/);
});

test('BUTY redirects guests and expired sessions to the shared login with a safe return path', () => {
  const worker = read('worker/index.js');
  const route = worker.slice(worker.indexOf("url.pathname==='/buty'"), worker.indexOf("url.pathname==='/buty'") + 900);
  assert.match(route, /readSession\(request,env\)/);
  assert.match(route, /Response\.redirect/);
  assert.match(route, /\/account\//);
  assert.match(route, /next/);
  assert.ok(route.indexOf('readSession(request,env)') < route.indexOf('env.ASSETS.fetch'));
});

test('BUTY vision endpoint is routed through the shared authenticated handler', () => {
  const worker = read('worker/index.js');
  assert.match(worker, /url\.pathname\.startsWith\(['"]\/api\/buty\/['"]\)/);
  assert.match(worker, /handleButy\(request,env,readSession\)/);
});

test('BUTY motion design includes lightweight 3D depth, entry animation, and reduced-motion support', () => {
  const css = read('buty/buty.css');
  assert.match(css, /@keyframes\s+buty-/);
  assert.match(css, /perspective:/);
  assert.match(css, /transform-style:\s*preserve-3d/);
  assert.match(css, /prefers-reduced-motion/);
  assert.match(css, /will-change:/);
});
