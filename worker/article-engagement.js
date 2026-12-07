const DATA_REPO='sepehrirl/redlighte-data';
const MAX_COMMENT_LENGTH=1000;
const SLUG_PATTERN=/^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export async function handleArticleEngagement(request,env,url){
  const cors=articleCorsHeaders(request);
  if(request.method==='OPTIONS')return new Response(null,{status:204,headers:cors});
  if(request.method!=='GET'&&request.method!=='POST')return articleJson({error:'Method not allowed.'},405,{...cors,Allow:'GET,POST,OPTIONS'});

  const body=request.method==='POST'?await request.json().catch(()=>({})):{};
  const slug=cleanArticleSlug(request.method==='GET'?url.searchParams.get('slug'):body?.slug);
  if(!slug)return articleJson({error:'Article slug is required.'},400,cors);

  try{
    if(env.ARTICLES_DB)return await handleD1Engagement(request,env,slug,body,cors);
    return await handleLegacyEngagement(request,env,slug,body,cors);
  }catch(error){
    console.error('ARTICLE_ENGAGEMENT_ERROR',error);
    return articleJson({error:'Article engagement service is temporarily unavailable.'},500,cors);
  }
}

async function handleD1Engagement(request,env,slug,body,cors){
  const db=env.ARTICLES_DB;
  const session=await readArticleSession(request,env);

  if(request.method==='GET'){
    const [likeRow,likedRow,commentRows]=await Promise.all([
      db.prepare('SELECT COUNT(*) AS likes FROM article_likes WHERE article_slug = ?').bind(slug).first(),
      session?db.prepare('SELECT 1 AS liked FROM article_likes WHERE article_slug = ? AND user_id = ? LIMIT 1').bind(slug,session.id).first():Promise.resolve(null),
      db.prepare('SELECT id, user_id AS userId, username, display_name AS name, text, created_at AS createdAt FROM article_comments WHERE article_slug = ? ORDER BY created_at DESC LIMIT 100').bind(slug).all(),
    ]);
    const comments=(commentRows?.results||[]).reverse().map(commentShape);
    return articleJson({likes:Number(likeRow?.likes)||0,liked:!!likedRow,comments},200,cors);
  }

  if(!session)return articleJson({error:'Unauthorized.'},401,cors);
  const userId=String(session.id||'');
  const username=String(session.username||'');
  if(!userId||!username)return articleJson({error:'Unauthorized.'},401,cors);

  if(body?.action==='like'){
    await db.prepare('INSERT OR IGNORE INTO article_likes (article_slug, user_id, username, created_at) VALUES (?, ?, ?, ?)')
      .bind(slug,userId,username,new Date().toISOString()).run();
    const [count,liked]=await getLikeState(db,slug,userId);
    return articleJson({ok:true,likes:count,liked},200,cors);
  }

  if(body?.action==='unlike'){
    await db.prepare('DELETE FROM article_likes WHERE article_slug = ? AND user_id = ?').bind(slug,userId).run();
    const [count,liked]=await getLikeState(db,slug,userId);
    return articleJson({ok:true,likes:count,liked},200,cors);
  }

  if(body?.action==='comment'){
    const text=typeof body?.text==='string'?body.text.trim():'';
    if(!text)return articleJson({error:'Comment is required.'},400,cors);
    if(text.length>MAX_COMMENT_LENGTH)return articleJson({error:'Comment is too long.'},413,cors);
    await db.prepare('INSERT INTO article_comments (id, article_slug, user_id, username, display_name, text, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .bind(crypto.randomUUID(),slug,userId,username,String(session.name||username),text,new Date().toISOString()).run();
    const comments=await getLatestComments(db,slug);
    return articleJson({ok:true,comments},201,cors);
  }

  return articleJson({error:'Unknown action.'},400,cors);
}

async function getLikeState(db,slug,userId){
  const [countRow,likedRow]=await Promise.all([
    db.prepare('SELECT COUNT(*) AS likes FROM article_likes WHERE article_slug = ?').bind(slug).first(),
    db.prepare('SELECT 1 AS liked FROM article_likes WHERE article_slug = ? AND user_id = ? LIMIT 1').bind(slug,userId).first(),
  ]);
  return [Number(countRow?.likes)||0,!!likedRow];
}

async function getLatestComments(db,slug){
  const result=await db.prepare('SELECT id, user_id AS userId, username, display_name AS name, text, created_at AS createdAt FROM article_comments WHERE article_slug = ? ORDER BY created_at DESC LIMIT 100').bind(slug).all();
  return (result?.results||[]).reverse().map(commentShape);
}

function commentShape(comment){
  return {
    id:String(comment.id||''),
    userId:String(comment.userId||''),
    username:String(comment.username||''),
    name:String(comment.name||comment.username||'کاربر'),
    text:String(comment.text||''),
    createdAt:String(comment.createdAt||''),
  };
}

async function handleLegacyEngagement(request,env,slug,body,cors){
  const path=`articles/${slug}.json`;
  const file=await githubFile(env,path);
  const data=file?JSON.parse(file.content):{likes:[],comments:[]};
  data.likes=Array.isArray(data.likes)?data.likes:[];
  data.comments=Array.isArray(data.comments)?data.comments:[];

  if(request.method==='GET'){
    const session=await readArticleSession(request,env);
    return articleJson({likes:data.likes.length,liked:!!session&&data.likes.includes(session.username),comments:data.comments.slice(-100)},200,cors);
  }

  const session=await readArticleSession(request,env);
  if(!session)return articleJson({error:'Unauthorized.'},401,cors);
  if(body?.action==='like'||body?.action==='unlike'){
    const username=session.username;
    if(body.action==='like'&&!data.likes.includes(username))data.likes.push(username);
    if(body.action==='unlike')data.likes=data.likes.filter(x=>x!==username);
    await githubWrite(env,path,data,file?.sha||null,body.action==='like'?'Like article':'Unlike article');
    return articleJson({ok:true,likes:data.likes.length,liked:data.likes.includes(username)},200,cors);
  }
  if(body?.action==='comment'){
    const text=typeof body?.text==='string'?body.text.trim():'';
    if(!text)return articleJson({error:'Comment is required.'},400,cors);
    if(text.length>MAX_COMMENT_LENGTH)return articleJson({error:'Comment is too long.'},413,cors);
    data.comments.push({id:crypto.randomUUID(),userId:session.id,username:session.username,name:session.name,text,createdAt:new Date().toISOString()});
    data.comments=data.comments.slice(-100);
    await githubWrite(env,path,data,file?.sha||null,'Add article comment');
    return articleJson({ok:true,comments:data.comments},201,cors);
  }
  return articleJson({error:'Unknown action.'},400,cors);
}

export async function readArticleSession(request,env){
  const raw=readCookie(request,'redlighte_session');
  if(!raw)return null;
  const dot=raw.lastIndexOf('.');
  if(dot<1)return null;
  const payload=raw.slice(0,dot),sig=raw.slice(dot+1);
  try{
    const expected=await sign(payload,env.AUTH_SECRET);
    const legacy=await sign(payload,env.GITHUB_TOKEN);
    if(!timingSafeEqual(sig,expected)&&!timingSafeEqual(sig,legacy))return null;
    const data=JSON.parse(fromBase64(payload));
    return data?.exp&&data.exp>Date.now()?data:null;
  }catch{return null}
}
async function sign(value,secret){const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign']);const sig=await crypto.subtle.sign('HMAC',key,new TextEncoder().encode(value));return hex(new Uint8Array(sig))}
function timingSafeEqual(a,b){if(a.length!==b.length)return false;let x=0;for(let i=0;i<a.length;i++)x|=a.charCodeAt(i)^b.charCodeAt(i);return x===0}
function readCookie(request,name){const cookies=request.headers.get('Cookie')||'';const pair=cookies.split(';').map(value=>value.trim()).find(value=>value.startsWith(name+'='));return pair?pair.slice(name.length+1):''}
function fromBase64(value){const normalized=value.replaceAll(String.fromCharCode(10),'').replaceAll(String.fromCharCode(13),'');const binary=atob(normalized);const bytes=new Uint8Array(binary.length);for(let i=0;i<binary.length;i++)bytes[i]=binary.charCodeAt(i);return new TextDecoder().decode(bytes)}
function hex(bytes){return[...bytes].map(x=>x.toString(16).padStart(2,'0')).join('')}
export function cleanArticleSlug(value){const slug=String(value||'').trim().toLowerCase();return slug.length<=120&&SLUG_PATTERN.test(slug)?slug:''}
async function githubFile(env,path){const r=await fetch(`https://api.github.com/repos/${DATA_REPO}/contents/${path}?ref=main`,{headers:githubHeaders(env)});if(r.status===404)return null;if(!r.ok)throw new Error(`GitHub GET ${r.status}`);const x=await r.json();const bytes=Uint8Array.from(atob(x.content.replaceAll(String.fromCharCode(10),'')),c=>c.charCodeAt(0));return{sha:x.sha,content:new TextDecoder().decode(bytes)}}
async function githubWrite(env,path,data,sha,message){const content=toBase64(JSON.stringify(data,null,2));const r=await fetch(`https://api.github.com/repos/${DATA_REPO}/contents/${path}`,{method:'PUT',headers:{...githubHeaders(env),'Content-Type':'application/json'},body:JSON.stringify({message,content,branch:'main',...(sha?{sha}:{})})});if(!r.ok)throw new Error(`GitHub PUT ${r.status}: ${await r.text()}`)}
function githubHeaders(env){return{Authorization:`Bearer ${env.GITHUB_TOKEN}`,Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28','User-Agent':'Redlighte'}}
function toBase64(text){const bytes=new TextEncoder().encode(text);let s='';for(let i=0;i<bytes.length;i+=0x8000)s+=String.fromCharCode(...bytes.subarray(i,i+0x8000));return btoa(s)}
export function articleJson(data,status,headers){return new Response(JSON.stringify(data),{status,headers:{...headers,'Content-Type':'application/json','Cache-Control':'no-store'}})}
export function articleCorsHeaders(request,methods='GET,POST,OPTIONS'){const origin=request.headers.get('Origin');let allowed='https://redlighte.ir';try{const parsed=new URL(origin);if(parsed.protocol==='https:'&&['redlighte.ir','www.redlighte.ir'].includes(parsed.hostname)&&origin===parsed.origin)allowed=origin}catch{}return{'Access-Control-Allow-Origin':allowed,'Access-Control-Allow-Credentials':'true','Access-Control-Allow-Headers':'Content-Type','Access-Control-Allow-Methods':methods,'Vary':'Origin'}}
