import core from './index-core.js';
import googleAuth from './google-auth.js';
import { handleGameApi } from './game-api.js';
import { resolvePulseContext, commitPulseAfterChat, getPulse, publicPulse, updatePulseSettings } from './pulse.js';
import { getPulseSession } from './pulse-auth.js';
import { handleRoom, RoomDurableObject, PresenceDurableObject, RoomIndexDurableObject } from './room.js';
import { handleLiveShare, LiveShareDurableObject } from './live-share.js';
import { handleVault } from './vault.js';
import { handleArticleEngagement } from './article-engagement.js';
import { handleArticleLibrary } from './article-library.js';
import { runScheduledArticlePublisher, handleAutomatedArticleRequest } from './articles-autopublisher.js';
import { ConversationContextDurableObject } from './conversation-context.js';
import { handleMessenger } from './messenger.js';
import { handleDownloader, DownloaderQueueDurableObject } from './downloader.js';
import { handleDownloaderPage } from './downloader-page.js';
export { RoomDurableObject, PresenceDurableObject, RoomIndexDurableObject, LiveShareDurableObject, ConversationContextDurableObject, DownloaderQueueDurableObject };
export default { async scheduled(controller,env,ctx){return runScheduledArticlePublisher(controller,env,ctx)}, async fetch(request,env,ctx){const url=new URL(request.url);if(url.pathname==='/')return withEcosystemTheme(await env.ASSETS.fetch(new Request(new URL('/index.html',request.url),request)));if(url.pathname.startsWith('/api/downloader/'))return handleDownloader(request,env,url,getPulseSession);if(url.pathname.startsWith('/api/messenger/'))return handleMessenger(request,env,ctx,url);if(url.pathname==='/messenger'||url.pathname==='/messenger/')return withEcosystemTheme(await env.ASSETS.fetch(new Request(new URL('/messenger/index.html',request.url),request)));if(url.pathname==='/Account'||url.pathname==='/Account/'||url.pathname==='/account'||url.pathname==='/account/')return withEcosystemTheme(await env.ASSETS.fetch(new Request(new URL('/account/index.html',request.url),request)));if(url.pathname==='/room'||url.pathname==='/room/'||/^\/room\/[^/]+$/.test(url.pathname))return withEcosystemTheme(await env.ASSETS.fetch(new Request(new URL('/room/index.html',request.url),request)));if(url.pathname==='/now'||url.pathname==='/now/')return withEcosystemTheme(await env.ASSETS.fetch(new Request(new URL('/now/index.html',request.url),request)));if(url.pathname==='/vault'||url.pathname==='/vault/')return withEcosystemTheme(await env.ASSETS.fetch(new Request(new URL('/vault/index.html',request.url),request)));if(url.pathname==='/down'||url.pathname.startsWith('/down/'))return handleDownloaderPage(request,url);if(url.pathname.startsWith('/api/game/'))return handleGameApi(request,env,url);if(url.pathname.startsWith('/api/vault'))return handleVault(request,env,url);if(url.pathname.startsWith('/api/auth/google'))return googleAuth.fetch(request,env,ctx);if(url.pathname.startsWith('/api/room-live/'))return handleLiveShare(request,env,url);if(url.pathname.startsWith('/api/room'))return handleRoom(request,env,ctx,url);if(url.pathname==='/api/pulse'||url.pathname==='/api/pulse/settings')return handlePulse(request,env,url.pathname);if(url.pathname==='/api/articles/engagement')return handleArticleEngagement(request,env,url);if(url.pathname.startsWith('/api/articles/me/')||/^\/api\/articles\/[^/]+\/(?:bookmark|progress)$/.test(url.pathname))return handleArticleLibrary(request,env,url);if(url.pathname==='/articles/library'||url.pathname==='/articles/library/')return withEcosystemTheme(await env.ASSETS.fetch(new Request(new URL('/articles/library/index.html',request.url),request)));
const automatedArticleResponse=await handleAutomatedArticleRequest(request,env,url);if(automatedArticleResponse)return url.pathname.startsWith('/articles/')?enhanceArticlePage(withEcosystemTheme(automatedArticleResponse)):automatedArticleResponse;
if(url.pathname==='/articles/ai-generated-drug-aging-2026/'||url.pathname==='/articles/ai-generated-drug-aging-2026')return enhanceArticlePage(withEcosystemTheme(await env.ASSETS.fetch(new Request(new URL('/articles/ai-generated-drug-aging-2026/index.html',request.url),request))));
let pulseResult=null,pulseSession=null,coreRequest=request;if(url.pathname==='/api/chat'&&request.method==='POST'){try{pulseSession=await getPulseSession(request,env);if(pulseSession){const body=await request.clone().json(),input=typeof body?.message==='string'?body.message.trim():'';const messages=Array.isArray(body?.messages)?body.messages:[];if(input){pulseResult=await resolvePulseContext(env,pulseSession.username,input,messages);if(pulseResult.context){coreRequest=new Request(request,{body:JSON.stringify({...body,transient_context:pulseResult.context})})}}}}catch(error){console.error('PULSE_CONTEXT_ERROR',error);coreRequest=request}}let response=await withEcosystemTheme(await core.fetch(coreRequest,env,ctx));if(url.pathname==='/game'||url.pathname==='/game/'||url.pathname==='/game/index.html'){try{const html=await response.clone().text();if(response.ok&&html.includes('/game/game.js')){const injected=html.replace('</body>','<script src="/game/phase2.js"></script></body>');const h=new Headers(response.headers);h.delete('content-length');response=new Response(injected,{status:response.status,statusText:response.statusText,headers:h})}}catch(error){console.error('GAME_PHASE2_INJECT_ERROR',error)}}response=await enhanceArticlePage(response);if(url.pathname==='/'&&response.ok&&String(response.headers.get('content-type')||'').includes('text/html')){try{const html=await response.text(),injection='<a href="/now/" class="redlighte-now-access" aria-label="Open Redlighte Now">✦ <span>Redlighte Now</span></a><style>.redlighte-now-access{position:fixed;left:18px;bottom:18px;z-index:40;display:inline-flex;align-items:center;gap:8px;padding:10px 14px;border:1px solid rgba(var(--accent-rgb,255,48,69),.3);border-radius:999px;background:rgba(12,12,14,.72);color:#fff;text-decoration:none;font:800 12px/1 Inter,system-ui,sans-serif;box-shadow:0 12px 35px rgba(0,0,0,.25);backdrop-filter:blur(20px);transition:.25s ease}.redlighte-now-access:hover{transform:translateY(-3px);border-color:rgba(var(--accent-rgb,255,48,69),.65);background:rgba(var(--accent-rgb,255,48,69),.12)}@media(max-width:600px){.redlighte-now-access{left:12px;bottom:12px;font-size:11px}}</style>';const h=new Headers(response.headers);h.delete('content-length');response=new Response(html.replace('</body>',injection+'</body>'),{status:response.status,statusText:response.statusText,headers:h})}catch(error){console.error('NOW_ACCESS_INJECT_ERROR',error)}}if(url.pathname!=='/api/chat'||request.method!=='POST'||!response.ok)return response;try{const payload=await response.clone().json();if(payload?.memory&&typeof payload.message==='string'){const marker=/\n\n🧠\s+(?:Saved to Memory|Memory updated)\s+—\s+(.+)$/s,match=payload.message.match(marker);if(match){const updated=payload.memory.action==='updated',title=updated?'MEMORY UPDATED':'SAVED TO MEMORY',type=String(payload.memory.type||'memory').toUpperCase(),content=match[1].trim().replace(/[\r\n]+/g,' '),compact=content.length>140?`${content.slice(0,137)}…`:content;payload.message=payload.message.replace(marker,`\n\n✦  ${title}\n   ${type}\n   ${compact}`);payload.memory.notification={title,type,content:compact}}}if(pulseResult&&pulseSession&&typeof payload.message==='string'){try{const saved=await commitPulseAfterChat(env,pulseSession.username,pulseResult.data,pulseResult.file,payload.message);payload.pulse=publicPulse(saved||pulseResult.data)}catch(error){console.error('PULSE_SAVE_ERROR',error);payload.pulse=publicPulse(pulseResult.data)}}const headers=new Headers(response.headers);headers.set('Content-Type','application/json; charset=utf-8');headers.set('Cache-Control','no-store');return new Response(JSON.stringify(payload),{status:response.status,statusText:response.statusText,headers})}catch{return response}}};
async function handlePulse(request,env,path){const cors=pulseCors(request);if(request.method==='OPTIONS')return new Response(null,{status:204,headers:cors});const session=await getPulseSession(request,env);if(!session)return pulseJson({error:'Unauthorized.'},401,cors);try{if(path==='/api/pulse'&&request.method==='GET'){const {data}=await getPulse(env,session.username);return pulseJson({pulse:publicPulse(data)},200,cors)}if(path==='/api/pulse/settings'&&(request.method==='PUT'||request.method==='POST')){const body=await request.json();const data=await updatePulseSettings(env,session.username,body?.enabled);return pulseJson({pulse:publicPulse(data)},200,cors)}return pulseJson({error:'Not found.'},404,cors)}catch(error){console.error('PULSE_API_ERROR',error);return pulseJson({error:'Pulse service error.'},500,cors)}}
function pulseCors(request){const origin=request.headers.get('Origin');const allowed=origin&&/^https:\/\/(?:www\.)?redlighte\.ir$/.test(origin)?origin:'https://redlighte.ir';return{'Access-Control-Allow-Origin':allowed,'Access-Control-Allow-Credentials':'true','Access-Control-Allow-Headers':'Content-Type','Access-Control-Allow-Methods':'GET,PUT,POST,OPTIONS',Vary:'Origin'}}function pulseJson(data,status,headers){return new Response(JSON.stringify(data),{status,headers:{...headers,'Content-Type':'application/json','Cache-Control':'no-store'}})}

async function enhanceArticlePage(response){
  const contentType=String(response?.headers?.get('content-type')||'').toLowerCase();
  if(!response||!response.ok||!contentType.includes('text/html'))return response;
  try{
    const html=await response.clone().text();
    const isArticleDocument=/<article/i.test(html)||html.includes('article-page')||['"@type":"Article"','"@type": "Article"','"@type":"NewsArticle"','"@type": "NewsArticle"','"@type":"BlogPosting"','"@type": "BlogPosting"'].some(schema=>html.includes(schema));
    if(!isArticleDocument||!/<\/body>/i.test(html))return response;
    const headers=new Headers(response.headers);
    headers.delete('content-length');
    headers.delete('content-encoding');
    headers.delete('content-md5');
    headers.delete('etag');
    let enhanced=html.replace(/\/articles\/engagement\.js(?:\?[^"'>]*)?/gi,'/articles/engagement.js?v=20261206-sticky-bar');
    if(!enhanced.toLowerCase().includes('/articles/engagement.js'))enhanced=enhanced.replace(/<\/body>/i,'<script src="/articles/engagement.js?v=20261206-sticky-bar" defer></script></body>');
    if(!enhanced.toLowerCase().includes('/articles/article-shell.css'))enhanced=enhanced.replace(/<\/head>/i,'<link rel="stylesheet" href="/articles/article-shell.css?v=20261206-sticky-bar"></head>');
    if(!enhanced.toLowerCase().includes('/articles/article-shell.js'))enhanced=enhanced.replace(/<\/body>/i,'<script src="/articles/article-shell.js?v=20261206-sticky-bar" defer></script></body>');
    return new Response(enhanced,{status:response.status,statusText:response.statusText,headers});
  }catch(error){
    console.error('ARTICLE_SHELL_INJECT_ERROR',error);
    return response;
  }
}

async function withEcosystemTheme(response){
  const contentType=String(response?.headers?.get('content-type')||'').toLowerCase();
  if(!response||!response.ok||!contentType.includes('text/html'))return response;
  try{
    const html=await response.clone().text();
    if(!/<\/head>/i.test(html)||html.includes('/ecosystem-theme.js'))return response;
    const headers=new Headers(response.headers);
    headers.delete('content-length');
    headers.delete('content-encoding');
    headers.delete('content-md5');
    headers.delete('etag');
    const script='<script src="/ecosystem-theme.js?v=3" defer></script>';
    return new Response(html.replace(/<\/head>/i,script+'</head>'),{status:response.status,statusText:response.statusText,headers});
  }catch(error){
    console.error('ECOSYSTEM_THEME_INJECTION_ERROR',error);
    return response;
  }
}
