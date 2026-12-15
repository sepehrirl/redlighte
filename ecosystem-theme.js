(()=>{'use strict';
const PRESETS={
  'redlighte-red':'#ff3045',
  ruby:'#e11d48',
  crimson:'#dc2626',
  scarlet:'#ef233c',
  vermilion:'#ff3b30',
  cherry:'#ff1744',
  rose:'#f43f5e',
  'deep-red':'#b91c1c',
  pink:'#ec4899',
  'neon-green':'#39ff88',
  'lime-green':'#b7f000',
  'green':'#16a085',
  turquoise:'#06b6d4',
  purple:'#8b5cf6',
  lilac:'#c4a7ff',
  orange:'#f97316',
  yellow:'#facc15',
  'sky-blue':'#38bdf8',
  'petrol-blue':'#087e8b',
  blue:'#3b82f6',
  amber:'#f59e0b',
  brown:'#95613f',
  mocha:'#b38b69'
};
const DEFAULTS={theme:'dark',accent:'#ff3045',accentPreset:'redlighte-red'};
const root=document.documentElement;
const cacheKey='redlighte_unified_theme_v2';
const hexToRgb=hex=>{const m=String(hex||'').match(/^#([0-9a-f]{6})$/i);if(!m)return'255,48,69';const n=parseInt(m[1],16);return[(n>>16)&255,(n>>8)&255,n&255].join(',')};
const hueShift=hex=>{
  const n=parseInt(String(hex).replace('#',''),16),r=((n>>16)&255)/255,g=((n>>8)&255)/255,b=(n&255)/255;
  const max=Math.max(r,g,b),min=Math.min(r,g,b),delta=max-min;
  let hue=0;
  if(delta){if(max===r)hue=60*(((g-b)/delta)%6);else if(max===g)hue=60*((b-r)/delta+2);else hue=60*((r-g)/delta+4)}
  if(hue<0)hue+=360;
  return(((hue-354+540)%360)-180)+'deg';
};
const resolvedTheme=value=>value==='system'?(matchMedia('(prefers-color-scheme: light)').matches?'light':'dark'):(value==='light'?'light':'dark');
function resolveAccent(settings){
  const preset=String(settings?.accentPreset||'');
  if(preset==='adaptive-monochrome')return resolvedTheme(settings?.theme)==='light'?'#171717':'#ffffff';
  if(PRESETS[preset])return PRESETS[preset];
  const legacy=String(settings?.accent||'').toLowerCase();
  return /^#[0-9a-f]{6}$/.test(legacy)?legacy:DEFAULTS.accent;
}
function apply(settings,emitChange=true){
  const value={...DEFAULTS,...(settings||{})};
  const theme=resolvedTheme(value.theme);
  const accent=resolveAccent(value);
  const rgb=hexToRgb(accent);
  const accentStrong='color-mix(in srgb, '+accent+' 78%, white)';
  root.dataset.redlighteTheme=theme;
  root.classList.toggle('light',theme==='light');
  root.dataset.redlighteAccent=String(value.accentPreset||'custom');
  root.dataset.messengerTheme=theme;
  root.style.setProperty('--red',accent);
  root.style.setProperty('--rl-accent-color',accent);
  root.style.setProperty('--rl-accent-rgb',rgb);
  root.style.setProperty('--rl-accent-text',theme==='light'?'#171717':'#ffffff');
  root.style.setProperty('--rl-accent-border','rgba('+rgb+',.58)');
  root.style.setProperty('--rl-accent-glow','rgba('+rgb+',.24)');
  root.style.setProperty('--red2',accentStrong);
  root.style.setProperty('--redSoft','rgba('+rgb+',.13)');
  root.style.setProperty('--accent',accent);
  root.style.setProperty('--accent-strong',accentStrong);
  root.style.setProperty('--accent-soft','rgba('+rgb+',.13)');
  root.style.setProperty('--accent-rgb',rgb);
  root.style.setProperty('--accent-shadow','rgba('+rgb+',.28)');
  root.style.setProperty('--accent-hue-shift',hueShift(accent));
  root.style.setProperty('--rl-accent',accent);
  root.style.setProperty('--rl-accent-bright',accentStrong);
  root.style.setProperty('--rl-accent-wash','rgba('+rgb+',.16)');
  root.style.setProperty('--rl-control-radius','14px');
  root.style.setProperty('accent-color',accent);
  const meta=document.querySelector('meta[name="theme-color"]');
  if(meta)meta.setAttribute('content',theme==='light'?'#f7f7f9':'#09090c');
  ensureLogoTheme();
  ensureControlTheme();
  if(emitChange)window.dispatchEvent(new CustomEvent('redlighte:themechange',{detail:{theme,accent,preset:value.accentPreset||null}}));
}
function ensureLogoTheme(){
  if(document.getElementById('redlighte-unified-logo-theme'))return;
  const style=document.createElement('style');style.id='redlighte-unified-logo-theme';
  const logos='img[src*="/assets/icon-"],img[src*="/articles/articles-icon.svg"],img[src*="/game/redlighte-game-icon.svg"],img[src*="/account/redlighte-account.svg"],img[src*="/messenger/icon.svg"],img[src*="redlighte-logo"],img[alt*="Redlighte"]:not([data-preserve-image-colors]),img[alt*="REDLIGHTE"]:not([data-preserve-image-colors]),svg[aria-label*="Redlighte"],svg[class*="logo"],svg[class*="brand"],.brand-logo,.logo-mark img,.brand img,svg[data-brand-logo]';
  const scoped=prefix=>logos.split(',').map(selector=>prefix+' '+selector).join(',');
  style.textContent=logos+'{filter:hue-rotate(var(--accent-hue-shift)) saturate(1.12)}'+scoped('html[data-redlighte-theme="dark"][data-redlighte-accent="adaptive-monochrome"]')+'{filter:brightness(0) invert(1)}'+scoped('html[data-redlighte-theme="light"][data-redlighte-accent="adaptive-monochrome"]')+'{filter:brightness(0)}'+':root{accent-color:var(--red)}'+':where([data-accent],.accent-color,.brand-accent,.accent-fill){color:var(--red)!important}'+':where([data-accent-bg],.accent-bg,.brand-accent-bg,.accent-surface){background-color:var(--red)!important;border-color:var(--red)!important}'+':where(.accent-border,[data-accent-border]){border-color:var(--red)!important}'+':where(.accent-fill,[data-accent-fill]){fill:var(--red)!important}'+':where(.accent-stroke,[data-accent-stroke]){stroke:var(--red)!important}';
  document.head.appendChild(style);
}
function ensureControlTheme(){
  if(document.getElementById('redlighte-unified-control-theme'))return;
  const style=document.createElement('style');style.id='redlighte-unified-control-theme';
  style.textContent=':root{--rl-control-radius:14px}'+
    ':where(input:not([type="checkbox"]):not([type="radio"]):not([type="range"]):not([type="color"]):not([type="file"]):not([type="hidden"]):not([type="button"]):not([type="submit"]):not([type="reset"]),textarea,select,[contenteditable="true"]){border-radius:var(--rl-control-radius)!important}'+
    ':where(input:not([type="checkbox"]):not([type="radio"]):not([type="range"]):not([type="color"]):not([type="file"]):not([type="hidden"]):not([type="button"]):not([type="submit"]):not([type="reset"]),textarea,select,[contenteditable="true"]):focus-visible{border-color:var(--red)!important;box-shadow:0 0 0 3px rgba(var(--accent-rgb),.13)!important;outline:0}';
  document.head.appendChild(style);
}
function cache(settings){try{localStorage.setItem(cacheKey,JSON.stringify(settings))}catch{}}
function readCache(){try{const cached=JSON.parse(localStorage.getItem(cacheKey)||'null');if(cached)return cached;return{theme:localStorage.getItem('redlighte_theme')||DEFAULTS.theme,accent:localStorage.getItem('redlighte_accent')||DEFAULTS.accent}}catch{return null}}
const cached=readCache();
if(cached)apply(cached);
else apply(DEFAULTS);
let localChangeRevision=0;
async function sync(){
  const revisionAtStart=localChangeRevision;
  try{
    const response=await fetch('/api/account/data',{credentials:'include',cache:'no-store'});
    if(!response.ok)return;
    const data=await response.json();
    if(localChangeRevision!==revisionAtStart)return;
    const settings=data?.settings&&typeof data.settings==='object'?data.settings:DEFAULTS;
    cache(settings);
    apply(settings);
  }catch{}
}
sync();
window.addEventListener('redlighte:themechange',event=>{
  const detail=event.detail||{};
  const settings={...readCache(),theme:detail.theme||'dark',accent:detail.accent||DEFAULTS.accent,accentPreset:detail.preset||'redlighte-red'};
  localChangeRevision++;
  cache(settings);
  apply(settings,false);
});
window.RedlighteTheme=Object.freeze({
  apply(settings){const value={...(readCache()||DEFAULTS),...(settings||{})};localChangeRevision++;cache(value);apply(value);return resolveAccent(value)},
  get(){const value=readCache()||DEFAULTS;return{...value,accent:resolveAccent(value)}}
});
if(window.matchMedia){
  const media=matchMedia('(prefers-color-scheme: light)');
  media.addEventListener?.('change',()=>{const settings=readCache()||DEFAULTS;if(settings.theme==='system'||settings.accentPreset==='adaptive-monochrome')apply(settings)});
}
window.addEventListener('storage',event=>{if(event.key===cacheKey){const settings=readCache();if(settings)apply(settings)}});
})();