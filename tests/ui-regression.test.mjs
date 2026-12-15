import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const read = file => fs.readFileSync(file, 'utf8');

test('AI home script parses and has no escaped source newline', () => {
  const source = read('app.js');
  assert.doesNotMatch(source, /\\nfunction add\(/);
  assert.doesNotThrow(() => new vm.Script(source));
});

test('Articles longform enhancement parses with quoted Persian keys', () => {
  const source = read('articles/longform.js');
  assert.doesNotMatch(source, /intro=\{هوش مصنوعی:/);
  assert.doesNotMatch(source, /extra=\{هوش مصنوعی:/);
  assert.doesNotThrow(() => new vm.Script(source));
});

test('Messenger script parses and has resilient avatar loading', () => {
  const source = read('messenger/app.js');
  assert.match(source, /assets\/avatars\/.*20261203-4/);
  assert.match(source, /addEventListener\('error'/);
  assert.doesNotThrow(() => new vm.Script(source));
});

test('Messenger uses the central ecosystem appearance instead of a local accent override', () => {
  const html = read('messenger/index.html');
  const source = read('messenger/app.js');
  assert.match(html, /ظاهر یکپارچه اکوسیستم/);
  assert.match(html, /href="\/account\/">مدیریت رنگ و پوسته/);
  assert.doesNotMatch(html, /messenger-accent-dialog|id="messenger-theme"/);
  assert.match(source, /getComputedStyle\(document\.documentElement\).*getPropertyValue\('--red'\)/);
  assert.match(source, /redlighte:themechange/);
  assert.doesNotMatch(source, /style\.setProperty\('--red'/);
});

test('all 26 Messenger avatar SVG assets are present and non-empty', () => {
  const files = fs.readdirSync('assets/avatars').filter(name => /^[A-Z]\.svg$/.test(name)).sort();
  assert.equal(files.length, 26);
  for (const name of files) {
    const svg = read('assets/avatars/' + name);
    assert.match(svg, /<svg\b/);
    assert.match(svg, /<\/svg>/);
  }
});

test('shared Glisse theme does not style generic layout class names', () => {
  const css = read('glisse-theme.css');
  const unsafe = /(?:^|[,(])\s*\.(?:card|panel|row|box|wrap|nav|top|stat|toolbar|item|empty)(?=[\s,):.#\[]|$)/m;
  assert.doesNotMatch(css, unsafe);
  assert.match(css, /@keyframes rl-glass-enter/);
});

test('AI composer morphs into the sent message with reduced-motion support', () => {
  const source = read('app.js');
  const css = read('home-composer.css');
  const html = read('index.html');
  const sw = read('sw.js');
  assert.ok(source.includes('function beginComposerMorph(form,text)'));
  assert.ok(source.includes('function finishComposerMorph(morph,message)'));
  assert.ok(source.includes('sendMessage(input.value,false,form)'));
  assert.ok(source.includes('prefers-reduced-motion: reduce'));
  assert.ok(css.includes('.send-morph-overlay'));
  assert.ok(css.includes('.composer-send-preview'));
  assert.ok(html.includes('home-composer.css?v=20261215-send-morph-1'));
  assert.ok(sw.includes('redlighte-shell-v19'));
  assert.ok(sw.includes('home-composer.css?v=20261215-send-morph-1'));
  assert.doesNotThrow(() => new vm.Script(source));
});

test('AI send and navigation controls are present and wired', () => {
  const html = read('index.html');
  const source = read('app.js');
  assert.match(html, /id="menuButton"/);
  assert.match(html, /id="homeComposer"/);
  assert.match(html, /class="send-button"/);
  assert.match(source, /bind\(homeForm,homeInput\)/);
  assert.match(source, /\$\('#menuButton'\)\.onclick=openDrawer/);
});

test('PWA caches point at the repaired AI and shared UI assets', () => {
  const html = read('index.html');
  const sw = read('sw.js');
  const font = read('ecosystem-font.css');
  assert.ok(html.includes('glisse-theme.css?v=20261203-appearance-1'));
  assert.ok(html.includes('/styles.css?v=20261203-unified-theme-1'));
  assert.ok(sw.includes('/styles.css?v=20261203-unified-theme-1'));
  assert.ok(html.includes('/app.js?v=20261215-send-morph-2'));
  assert.ok(html.includes('/image-generation.css?v=20261215-image-experience-1'));
  assert.ok(sw.includes('/image-generation.css?v=20261215-image-experience-1'));
  assert.ok(sw.includes('redlighte-shell-v18'));
  assert.ok(sw.includes('/app.js?v=20261215-send-morph-1'));
  assert.ok(sw.includes('/ecosystem-theme.js?v=4'));
  assert.ok(sw.includes('/voice-input.js?v=20261207-voice-2'));
  assert.ok(sw.includes('/voice-input-core.mjs?v=20261207-voice-2'));
  assert.ok(sw.includes('/voice-input.css?v=20261207-voice-2'));
  assert.ok(sw.includes('/ecosystem-font.css?v=20261203-5'));
  assert.ok(sw.includes('glisse-theme.css?v=20261203-appearance-1'));
  assert.ok(font.includes('glisse-theme.css?v=20261203-appearance-1'));
});

test('Messenger assets and Article PWA caches are refreshed', () => {
  const html = read('messenger/index.html');
  const articlesSw = read('articles/sw.js');
  const messengerSw = read('messenger/sw.js');
  assert.match(html, /messenger\/style\.css\?v=20261203-unified-theme-2/);
  assert.match(html, /messenger\/app\.js\?v=20261203-unified-theme-2/);
  assert.match(articlesSw, /redlighte-articles-v9/);
  assert.ok(articlesSw.includes('/articles/library/'));
  assert.ok(articlesSw.includes('/articles/library.js?v=1'));
  assert.ok(articlesSw.includes('/articles/library.css?v=1'));
  assert.ok(articlesSw.includes('/articles/articles.css?v=20261206-dock'));
  assert.ok(articlesSw.includes('/ecosystem-theme.js?v=3'));
  assert.match(messengerSw, /redlighte-messenger-shell-v9/);
  assert.ok(messengerSw.includes('/ecosystem-theme.js?v=3'));
  assert.ok(messengerSw.includes('/ecosystem-font.css?v=20261203-5'));
});

test('Account accent selection stays inside the glass dialog', () => {
  const html = read('account/index.html');
  const inline = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)];
  assert.equal(inline.length, 1);
  assert.match(html, /id="accountAccentDialog"/);
  assert.doesNotMatch(html, /<select id="accentSelect"/);
  assert.match(html, /data-account-accent="redlighte-red"/ );
  assert.equal((html.match(/class="account-accent-option"/g) || []).length, 24);
  assert.match(inline[0][1], /accountAccentDialog\?\.showModal\(\)/);
  assert.match(inline[0][1], /accentPreset:preset/ );
  assert.match(inline[0][1], /accent:accentHexFor\(preset,theme\)/);
  assert.doesNotThrow(() => new vm.Script(inline[0][1]));
});

test('Persian AI and user messages opt into the ecosystem font', () => {
  const source = read('app.js');
  const font = read('ecosystem-font.css');
  assert.match(source, /function setMessageLanguage\(/);
  assert.match(source, /setMessageLanguage\(b,\s*text\)/);
  assert.match(source, /el\.lang\s*=\s*isPersian\s*\?\s*'fa'\s*:\s*'en'/);
  assert.match(source, /el\.dir\s*=\s*'auto'/);
  assert.match(font, /body \*:/);
  assert.match(font, /font-family: var\(--redlighte-font-fa\) !important/);
  assert.match(font, /Estedad/);
  assert.match(font, /fallback fonts supply missing glyphs/);
});

test('Unified ecosystem theme uses the central account preference and shared CSS tokens', () => {
  const theme = read('ecosystem-theme.js');
  const worker = read('worker/index.js');
  assert.match(theme, /fetch\('\/api\/account\/data'/);
  assert.match(theme, /credentials:'include'/);
  assert.match(theme, /accentPreset/);
  assert.match(theme, /--red/);
  assert.match(theme, /adaptive-monochrome/);
  assert.doesNotThrow(() => new vm.Script(theme));
  assert.match(worker, /withEcosystemTheme\(await core\.fetch/);
  assert.match(worker, /ecosystem-theme\.js\?v=3/);
  assert.match(worker, /new URL\('\/account\/index\.html'/);
});

test('main products consume the shared accent tokens for branded highlights', () => {
  const theme = read('ecosystem-theme.js');
  assert.ok(read('styles.css').includes('rgba(var(--accent-rgb)'));
  assert.ok(read('articles/articles.css').includes('rgba(var(--accent-rgb)'));
  assert.ok(read('room/styles.css').includes('rgba(var(--accent-rgb)'));
  assert.ok(read('game/game.css').includes('background:var(--red)'));
  assert.ok(read('agents/style.css').includes('background:var(--red)'));
  assert.ok(read('now/index.html').includes('rgba(var(--accent-rgb)'));
  assert.ok(read('vault/v3.js').includes("red:'var(--red)'"));
  assert.ok(theme.includes('hue-rotate(var(--accent-hue-shift)'));
  assert.ok(theme.includes('adaptive-monochrome'));
});



test('central theme runtime is loaded directly before product UI code', () => {
  for (const file of ['index.html','account/index.html','messenger/index.html','articles/index.html','game/index.html','room/index.html','agents/index.html','now/index.html','vault/index.html']) {
    assert.match(read(file), /<script src="\/ecosystem-theme\.js\?v=\d+"><\/script>/, file + ' must load the shared runtime');
  }
});

test('account accent choices preview, apply and persist immediately', () => {
  const html = read('account/index.html');
  const start = html.indexOf("accountAccentDialog?.addEventListener('click'");
  const end = html.indexOf("$('#themeSelect').addEventListener", start);
  const handler = html.slice(start, end);
  assert.match(handler, /async e=>/);
  assert.match(handler, /window\.RedlighteTheme\?\.apply\(settings\)/);
  assert.match(handler, /api\('\/api\/account\/data',\{method:'PUT'/);
  assert.match(handler, /account\.settings=\{\.\.\.\(account\.settings\|\|\{\}\),\.\.\.settings\}/);
});

test('runtime exposes one canonical setter and applies a selected preset to root tokens', async () => {
  const source = read('ecosystem-theme.js');
  const listeners = {};
  const values = {};
  const root = {dataset:{},classList:{toggle(){}},style:{setProperty(k,v){values[k]=v}}};
  const storage = new Map();
  const fakeWindow = {addEventListener(k,fn){(listeners[k] ||= []).push(fn)},dispatchEvent(e){for(const fn of listeners[e.type]||[])fn(e)}};
  class FakeCustomEvent {constructor(type,options={}){this.type=type;this.detail=options.detail}}
  const context = {
    window:fakeWindow,document:{documentElement:root,head:{appendChild(){}},querySelector(){return null},getElementById(){return null},createElement(){return {}}},
    localStorage:{getItem(k){return storage.get(k)||null},setItem(k,v){storage.set(k,v)}},
    CustomEvent:FakeCustomEvent,matchMedia(){return {matches:false}},fetch:async()=>({ok:true,status:200,json:async()=>({settings:{theme:'dark',accent:'#ff3045',accentPreset:'redlighte-red'}})})
  };
  vm.runInNewContext(source,context);
  context.window.RedlighteTheme.apply({theme:'dark',accent:'#39ff88',accentPreset:'neon-green'});
  assert.equal(values['--red'],'#39ff88');
  assert.equal(values['--accent'],'#39ff88');
  assert.equal(root.dataset.redlighteAccent,'neon-green');
  assert.equal(storage.has('redlighte_unified_theme_v2'),true);
});

test('AI appearance saves are serialized and only report login when the API returns 401', () => {
  const source = read('app.js');
  assert.match(source, /let appearanceSaveQueue=Promise\.resolve\(\)/);
  assert.match(source, /appearanceSaveQueue=appearanceSaveQueue\.catch\(\(\)=>\{\}\)\.then/);
  assert.match(source, /response\.status===401/);
  assert.match(source, /response\.status===409&&attempt===0/);
  assert.doesNotMatch(source, /ابتدا وارد حساب ردلایت شو/);
});

test('Messenger removes the unused Enter-send setting and its local preference logic', () => {
  const html = read('messenger/index.html');
  const source = read('messenger/app.js');
  assert.doesNotMatch(html, /messenger-enter-send|ارسال پیام با کلید Enter/);
  assert.doesNotMatch(source, /messenger-enter-send|enterSend|redlighte-messenger-prefs/);
  assert.match(source, /function applyMessengerPrefs\(\)/);
});

test('ecosystem-wide text controls use one rounded radius and accent focus ring', () => {
  const theme = read('ecosystem-theme.js');
  assert.match(theme, /--rl-control-radius/);
  assert.match(theme, /textarea,select/);
  assert.match(theme, /border-radius:var\(--rl-control-radius\)!important/);
  assert.match(theme, /border-color:var\(--red\)!important/);
});

test('shared Glisse accents and Messenger brand details resolve from the selected accent', () => {
  const glisse = read('glisse-theme.css');
  const messenger = read('messenger/style.css');
  assert.match(glisse, /--rl-accent: var\(--red/);
  assert.match(glisse, /rgba\(var\(--accent-rgb/);
  assert.match(glisse, /background: linear-gradient\(135deg, var\(--red2/);
  assert.match(messenger, /background:var\(--red\)/);
  assert.match(messenger, /color-mix\(in srgb,var\(--red\)/);
});

test('AI appearance picker writes to the central account preference', () => {
  const source = read('app.js');
  assert.match(source, /function saveCentralAppearance\(/);
  assert.match(source, /JSON\.stringify\(\{settings\}\)/);
  assert.match(source, /data-preset=/);
  assert.match(source, /redlighte:themechange/);
  assert.doesNotMatch(source, /localStorage\.setItem\('redlighte_accent'/);
});

test('shared theme change events do not recursively dispatch themselves', async () => {
  const source = read('ecosystem-theme.js');
  const listeners = {};
  let dispatched = 0;
  const root = {
    dataset: {},
    classList: { toggle() {} },
    style: { setProperty() {} }
  };
  const store = new Map();
  const fakeWindow = {
    addEventListener(type, fn) { (listeners[type] ||= []).push(fn); },
    dispatchEvent(event) {
      dispatched++;
      if (dispatched > 4) throw new Error('recursive theme event dispatch');
      for (const fn of listeners[event.type] || []) fn(event);
    },
    matchMedia() { return { matches: false, addEventListener() {} }; }
  };
  class FakeCustomEvent {
    constructor(type, options = {}) { this.type = type; this.detail = options.detail; }
  }
  const context = {
    window: fakeWindow,
    document: {
      documentElement: root,
      head: { appendChild() {} },
      querySelector() { return null; },
      getElementById() { return null; },
      createElement() { return {}; }
    },
    localStorage: {
      getItem(key) { return store.get(key) || null; },
      setItem(key, value) { store.set(key, value); }
    },
    CustomEvent: FakeCustomEvent,
    matchMedia: () => ({ matches: false }),
    fetch: async () => ({
      status: 200,
      ok: true,
      json: async () => ({ settings: { theme: 'dark', accent: '#ec4899', accentPreset: 'pink' } })
    })
  };
  vm.runInNewContext(source, context);
  await new Promise(resolve => setImmediate(resolve));
  assert.ok(dispatched <= 2, 'initial sync should emit at most one theme event');
  fakeWindow.dispatchEvent(new FakeCustomEvent('redlighte:themechange', {
    detail: { theme: 'light', accent: '#ec4899', preset: 'pink' }
  }));
  assert.ok(dispatched <= 3, 'a preference update must not cause recursive dispatch');
  assert.equal(root.style.setProperty ? root.dataset.redlighteTheme : undefined, 'light');
});

test('Worker theme injection reads a clone before returning untouched HTML', () => {
  const source = read('worker/index.js');
  assert.match(source, /async function withEcosystemTheme\(response\)[\s\S]*?response\.clone\(\)\.text\(\)/);
});

test('every Account Center accent preset is supported by the shared runtime and AI picker', () => {
  const account = read('account/index.html');
  const theme = read('ecosystem-theme.js');
  const app = read('app.js');
  const presets = [...account.matchAll(/<button[^>]*data-account-accent="([^"]+)"/g)].map(match => match[1]);
  assert.equal(presets.length, 24);
  for (const preset of presets) {
    if (preset === 'adaptive-monochrome') {
      assert.match(theme, /preset==='adaptive-monochrome'/);
    } else {
      assert.ok(theme.includes("'" + preset + "':") || theme.includes(preset + ":"), 'theme runtime is missing ' + preset);
    }
    assert.ok(app.includes("'" + preset + "'"), 'AI picker is missing ' + preset);
  }
});

test('ecosystem product accent styles use shared tokens without self-referential variables', () => {
  for (const file of [
    'styles.css',
    'articles/articles.css',
    'room/styles.css',
    'game/game.css',
    'agents/style.css',
    'messenger/style.css',
    'now/index.html',
    'account/index.html'
  ]) {
    const source = read(file);
    assert.doesNotMatch(source, /--red\s*:\s*var\(--red\)|--red2\s*:\s*var\(--red2\)/, file + ' has a self-referential accent token');
    assert.match(source, /var\(--red\)|var\(--accent-rgb\)/, file + ' does not consume shared accent tokens');
  }
});

test('Worker HTML rewriting removes stale transport and digest headers', () => {
  const source = read('worker/index.js');
  const start = source.indexOf('async function withEcosystemTheme');
  const end = source.indexOf('async function handlePulse', start);
  const wrapper = source.slice(start, end);
  for (const header of ['content-length', 'content-encoding', 'content-md5', 'etag']) {
    assert.ok(wrapper.includes("headers.delete('" + header + "')"), 'missing invalidated ' + header + ' header');
  }
});


test('Explore Redlighte is a full-page directory using the central theme and service logos', () => {
  const html = read('index.html');
  const css = read('ecosystem-explore.css');
  assert.match(html, /ecosystem-explore\.css\?v=20261207-2/);
  assert.match(html, /id="ecosystemModal"[^>]*aria-modal="true"/);
  assert.equal((html.match(/<a class="ecosystem-item(?: ecosystem-item-current)?"/g)||[]).length,8);
  for (const href of ['/','/articles/','/game/','/agents/','/room/index.html','/messenger/','/account/','/now/']) {
    assert.ok(html.includes('href="' + href + '"'), 'Explore is missing ' + href);
  }
  for (const logo of [
    '/assets/icon-192.svg',
    '/articles/articles-icon.svg',
    '/game/redlighte-game-icon.svg',
    '/assets/redlighte-agents-icon.svg',
    '/assets/redlighte-room-icon.svg',
    '/assets/redlighte-now-icon.svg'
  ]) {
    assert.ok(html.includes(logo), 'Explore is missing service logo ' + logo);
  }
  assert.match(css, /var\(--bg\)/);
  assert.match(css, /var\(--surface\)/);
  assert.match(css, /var\(--red\)/);
  assert.match(css, /prefers-reduced-motion/);
  assert.doesNotMatch(css, /#(?:ff3045|ff2b3d|e11d48)/i);
});


test('Explore Redlighte launcher button has polished states and follows the shared theme', () => {
  const html = read('index.html');
  const css = read('ecosystem-explore.css');
  assert.match(html, /ecosystem-explore\.css\?v=20261207-2/);
  assert.match(css, /\.ecosystem-launch>button\{/);
  assert.match(css, /\.ecosystem-launch>button:hover/);
  assert.match(css, /\.ecosystem-launch>button:active/);
  assert.match(css, /\.ecosystem-launch>button:focus-visible/);
  assert.match(css, /var\(--rl-accent-border\)/);
  assert.match(css, /var\(--rl-accent-wash\)/);
  assert.match(css, /rgba\(var\(--accent-rgb\)/);
  assert.match(css, /prefers-reduced-motion/);
});


test('Worker injects the Explore launcher styles from shared theme tokens', () => {
  const source = read('worker/index.js');
  assert.match(source, /rl-explore-launcher-styles/);
  assert.match(source, /html\.includes\('\/ecosystem-explore\.css'\)/);
  assert.match(source, /var\(--rl-accent-border\)/);
  assert.match(source, /var\(--accent-rgb\)/);
  assert.match(source, /new RegExp\('<\/head>'/);
});


test('AI chat Pulse middleware clones the request before rebuilding it', () => {
  const source = read('worker/index.js');
  const start = source.indexOf('let pulseResult=null,pulseSession=null,coreRequest=request;');
  const end = source.indexOf('let response=await withEcosystemTheme', start);
  assert.ok(start >= 0 && end > start, 'Pulse middleware block must exist');
  const block = source.slice(start, end);
  assert.equal(block.split('new Request(request.clone(),').length - 1, 3);
  assert.equal(block.includes('new Request(request,'), false);
});


test('AI navigation drawer uses the scoped floating Liquid Glass layout on desktop and mobile', () => {
  const html = read('index.html');
  const css = read('ui-upgrade.css');
  assert.match(html, /id="sidePanel"/);
  assert.match(html, /id="menuButton"/);
  assert.match(html, /id="closeMenuButton"/);
  assert.match(css, /Floating Liquid Glass navigation drawer — scoped to #sidePanel/);
  assert.match(css, /#sidePanel \.panel-sheet\{[^}]*border-radius:30px/);
  assert.match(css, /#sidePanel\.open \.panel-sheet\{[^}]*translate3d\(0,0,0\)/);
  assert.match(css, /@media\(max-width:700px\)[\s\S]*?#sidePanel \.panel-sheet\{[^}]*width:min\(420px,calc\(100vw - 16px\)\)/);
  assert.match(css, /@media\(prefers-reduced-motion:reduce\)[\s\S]*?#sidePanel \.panel-sheet/);
});

test('AI navigation accent follows the signed-in Account Center preference', () => {
  const css = read('ui-upgrade.css');
  const theme = read('ecosystem-theme.js');
  const start = css.indexOf('/* Floating Liquid Glass navigation drawer — scoped to #sidePanel */');
  assert.ok(start >= 0, 'Floating Glass navigation styles must exist');
  const menu = css.slice(start);
  assert.match(menu, /--menu-accent:var\(--rl-accent-color,var\(--red,#ff3045\)\)/);
  assert.match(menu, /--menu-accent-soft:var\(--rl-accent-wash,var\(--redSoft,/);
  assert.match(menu, /--menu-accent-strong:var\(--rl-accent-bright,var\(--red2,/);
  assert.match(menu, /var\(--menu-accent\)/);
  assert.match(menu, /var\(--menu-accent-soft\)/);
  assert.match(menu, /var\(--menu-accent-strong\)/);
  assert.match(menu, /var\(--menu-accent-border\)/);
  assert.match(menu, /var\(--menu-accent-glow\)/);
  assert.match(theme, /root\.style\.setProperty\('--rl-accent-color',accent\)/);
  assert.match(theme, /root\.style\.setProperty\('--rl-accent-wash','rgba\('/);
  assert.match(theme, /redlighte:themechange/);
});


test('mobile Floating Glass drawer overrides legacy full-width important rules', () => {
  const css = read('ui-upgrade.css');
  const marker = '/* Mobile-only correction: keep the glass drawer inset instead of inheriting the legacy full-width sheet. */';
  const start = css.indexOf(marker);
  assert.ok(start >= 0, 'mobile drawer correction must exist');
  const mobile = css.slice(start);
  assert.match(mobile, /#sidePanel \.panel-sheet\{[\s\S]*?width:min\(420px,calc\(100vw - 16px\)\)!important/);
  assert.match(mobile, /padding:18px!important/);
  assert.match(mobile, /border:1px solid[\s\S]*?!important/);
  assert.match(mobile, /height:calc\(100dvh - 16px\)!important/);
  assert.match(mobile, /@media\(max-width:380px\)/);
  assert.match(mobile, /overflow-y:auto!important/);
});


test('generated images are excluded from accent-driven brand logo filters', () => {
  const app = read('app.js');
  const theme = read('ecosystem-theme.js');
  assert.match(app, /img\.dataset\.preserveImageColors\s*=\s*'true'/);
  assert.match(theme, /img\[alt\*="Redlighte"\]:not\(\[data-preserve-image-colors\]\)/);
});


test('AI composer morph is wired for both button and keyboard submission', () => {
  const source = read('app.js');
  assert.match(source, /form\.addEventListener\('submit',e=>\{e\.preventDefault\(\);sendMessage\(input\.value,false,form\)\}\)/);
  assert.match(source, /button\.addEventListener\('click',e=>\{e\.preventDefault\(\);form\.requestSubmit\(\)\}\)/);
});

test('AI composer morph uses a longer, smooth motion curve', () => {
  const source = read('app.js');
  assert.match(source, /duration:8[0-9]{2}/);
  assert.match(source, /cubic-bezier\(\.16,1,\.3,1\)/);
});
