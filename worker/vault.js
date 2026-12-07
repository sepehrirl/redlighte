const DATA_REPO='amirsepehr2020/redlighte-data';

export async function handleVault(request,env,url){
  const cors=corsHeaders(request);
  if(request.method==='OPTIONS')return new Response(null,{status:204,headers:cors});
  try{
    const session=await readSession(request,env);
    if(!session)return json({error:'Unauthorized.',code:'AUTH_REQUIRED'},401,cors);
    const path=`vault/${session.username}.json`;
    const file=await githubFile(env,path);
    const loaded=await loadVault(file,env,session.username);
    const data=loaded.data;
    if(request.method==='GET'){
      if(loaded.legacy&&file)await saveVault(env,path,data,file.sha,'Encrypt legacy Vault data',session.username);
      return json({user:{id:session.id,name:session.name,username:session.username},collections:data.collections,items:data.items,trash:data.trash,stats:{items:data.items.length,favorites:data.items.filter(x=>x.favorite).length,collections:data.collections.length,trash:data.trash.length}},200,cors);
    }
    if(request.method==='POST'){
      const body=await request.json().catch(()=>null); const action=clean(body?.action,30)||'create';
      const now=new Date().toISOString();
      if(action==='create'){
        const title=clean(body?.title,120),content=clean(body?.body,20000),type=clean(body?.type,24).toLowerCase()||'note';
        if(!title||!content)return json({error:'Title and content are required.'},400,cors);
        if(!['note','link','code','bookmark','checklist','idea','document'].includes(type))return json({error:'Invalid item type.'},400,cors);
        if(data.items.length>=500)return json({error:'Vault item limit reached (500).'},409,cors);
        const collectionId=clean(body?.collectionId,80);if(!validCollectionId(data,collectionId))return json({error:'Collection not found.'},400,cors);
        if(body?.favorite!==undefined&&typeof body.favorite!=='boolean')return json({error:'Favorite must be a boolean.'},400,cors);
        if(body?.checked!==undefined&&typeof body.checked!=='boolean')return json({error:'Checked must be a boolean.'},400,cors);
        const item={id:crypto.randomUUID(),title,body:content,type,tags:tags(body?.tags),collectionId,favorite:body?.favorite===true,createdAt:now,updatedAt:now,checked:type==='checklist'?body?.checked===true:false};
        data.items.unshift(item);await saveVault(env,path,data,file?.sha||null,'Create Vault item',session.username);return json({item},201,cors);
      }
      if(action==='update'){
        const id=clean(body?.id,80),item=data.items.find(x=>x.id===id);if(!item)return json({error:'Item not found.'},404,cors);
        if(body.title!==undefined){const title=clean(body.title,120);if(!title)return json({error:'Title cannot be empty.'},400,cors);item.title=title}if(body.body!==undefined){const content=clean(body.body,20000);if(!content)return json({error:'Content cannot be empty.'},400,cors);item.body=content}if(body.type!==undefined){const type=clean(body.type,24).toLowerCase();if(!['note','link','code','bookmark','checklist','idea','document'].includes(type))return json({error:'Invalid item type.'},400,cors);item.type=type}if(body.tags!==undefined)item.tags=tags(body.tags);if(body.collectionId!==undefined){const collectionId=clean(body.collectionId,80);if(!validCollectionId(data,collectionId))return json({error:'Collection not found.'},400,cors);item.collectionId=collectionId}if(body.favorite!==undefined){if(typeof body.favorite!=='boolean')return json({error:'Favorite must be a boolean.'},400,cors);item.favorite=body.favorite}if(body.checked!==undefined){if(typeof body.checked!=='boolean')return json({error:'Checked must be a boolean.'},400,cors);item.checked=body.checked}item.updatedAt=now;
        await saveVault(env,path,data,file?.sha||null,'Update Vault item',session.username);return json({item},200,cors);
      }
      if(action==='collection_create'){
        const name=clean(body?.name,60);if(!name)return json({error:'Collection name is required.'},400,cors);if(data.collections.length>=100)return json({error:'Collection limit reached (100).'},409,cors);if(data.collections.some(x=>x.name.toLowerCase()===name.toLowerCase()))return json({error:'Collection already exists.'},409,cors);const c={id:crypto.randomUUID(),name,createdAt:now};data.collections.push(c);await saveVault(env,path,data,file?.sha||null,'Create Vault collection',session.username);return json({collection:c},201,cors);
      }
      if(action==='collection_delete'){const id=clean(body?.id,80);if(!data.collections.some(x=>x.id===id))return json({error:'Collection not found.'},404,cors);data.collections=data.collections.filter(x=>x.id!==id);data.items.forEach(x=>{if(x.collectionId===id)x.collectionId=''});await saveVault(env,path,data,file?.sha||null,'Delete Vault collection',session.username);return json({ok:true},200,cors)}
      if(action==='restore'){const id=clean(body?.id,80),idx=data.trash.findIndex(x=>x.id===id);if(idx<0)return json({error:'Item not found in trash.'},404,cors);if(data.items.length>=500)return json({error:'Vault item limit reached (500).'},409,cors);const item=data.trash.splice(idx,1)[0];item.deletedAt=undefined;item.updatedAt=now;if(!validCollectionId(data,item.collectionId))item.collectionId='';data.items.unshift(item);await saveVault(env,path,data,file?.sha||null,'Restore Vault item',session.username);return json({item},200,cors)}
      if(action==='permanent_delete'){const id=clean(body?.id,80),before=data.trash.length;data.trash=data.trash.filter(x=>x.id!==id);if(data.trash.length===before)return json({error:'Item not found in trash.'},404,cors);await saveVault(env,path,data,file?.sha||null,'Permanently delete Vault item',session.username);return json({ok:true},200,cors)}
      if(action==='empty_trash'){data.trash=[];await saveVault(env,path,data,file?.sha||null,'Empty Vault trash',session.username);return json({ok:true},200,cors)}
      return json({error:'Unknown action.'},400,cors);
    }
    if(request.method==='DELETE'){
      const id=clean(url.searchParams.get('id'),80),idx=data.items.findIndex(x=>x.id===id);if(idx<0)return json({error:'Item not found.'},404,cors);const item=data.items.splice(idx,1)[0];item.deletedAt=new Date().toISOString();data.trash.unshift(item);data.trash=data.trash.slice(0,500);await saveVault(env,path,data,file?.sha||null,'Move Vault item to trash',session.username);return json({ok:true},200,cors);
    }
    return json({error:'Method not allowed.'},405,{...cors,Allow:'GET,POST,DELETE,OPTIONS'});
  }catch(error){console.error('VAULT_API_ERROR',error);return json({error:'Vault service error.'},500,cors)}
}

const VAULT_FORMAT='redlighte-vault-aes-gcm-v1';

async function loadVault(file,env,username){
  if(!file)return{data:normalizeData(null),legacy:false};
  let stored;
  try{stored=JSON.parse(file.content)}catch{throw new Error('Vault storage format is invalid')}
  if(stored?.format===VAULT_FORMAT){
    const value=await decryptVault(stored,env,username);
    return{data:normalizeData(value),legacy:false};
  }
  return{data:normalizeData(stored),legacy:true};
}
function normalizeData(value){
  let d={version:3,collections:[],items:[],trash:[]};
  if(value&&typeof value==='object'&&!Array.isArray(value))d={...d,...value};
  if(!Array.isArray(d.collections))d.collections=[];
  if(!Array.isArray(d.items))d.items=[];
  if(!Array.isArray(d.trash))d.trash=[];
  d.version=3;
  d.items=d.items.map(x=>({...x,tags:Array.isArray(x.tags)?x.tags:[],collectionId:x.collectionId||'',favorite:!!x.favorite}));
  return d;
}
async function saveVault(env,path,data,sha,message,username){
  const encrypted=await encryptVault(data,env,username);
  await githubWrite(env,path,encrypted,sha,message);
}
async function encryptVault(value,env,username){
  const key=await importVaultKey(env.VAULT_ENCRYPTION_KEY);
  const iv=crypto.getRandomValues(new Uint8Array(12));
  const additionalData=new TextEncoder().encode('redlighte-vault:'+username+':v1');
  const plaintext=new TextEncoder().encode(JSON.stringify(value));
  const ciphertext=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData,tagLength:128},key,plaintext);
  return{format:VAULT_FORMAT,algorithm:'AES-256-GCM',version:1,iv:encodeBytesBase64(iv),ciphertext:encodeBytesBase64(new Uint8Array(ciphertext)),updatedAt:new Date().toISOString()};
}
async function decryptVault(envelope,env,username){
  if(envelope.algorithm!=='AES-256-GCM'||envelope.version!==1)throw new Error('Unsupported Vault encryption format');
  const iv=decodeBytesBase64(envelope.iv),ciphertext=decodeBytesBase64(envelope.ciphertext);
  if(iv.length!==12||ciphertext.length<16)throw new Error('Invalid Vault ciphertext');
  const key=await importVaultKey(env.VAULT_ENCRYPTION_KEY);
  const additionalData=new TextEncoder().encode('redlighte-vault:'+username+':v1');
  const plaintext=await crypto.subtle.decrypt({name:'AES-GCM',iv,additionalData,tagLength:128},key,ciphertext);
  return JSON.parse(new TextDecoder().decode(plaintext));
}
async function importVaultKey(value){
  if(typeof value!=='string'||!value.trim())throw new Error('Vault encryption key is not configured');
  const raw=decodeBytesBase64(value.trim());
  if(raw.length!==32)throw new Error('Vault encryption key must be 256 bits');
  return crypto.subtle.importKey('raw',raw,{name:'AES-GCM'},false,['encrypt','decrypt']);
}
function encodeBytesBase64(bytes){
  let binary='';
  for(let i=0;i<bytes.length;i+=0x8000)binary+=String.fromCharCode(...bytes.subarray(i,i+0x8000));
  return btoa(binary);
}
function decodeBytesBase64(value){
  if(typeof value!=='string'||!value)throw new Error('Invalid base64 value');
  const binary=atob(value),bytes=new Uint8Array(binary.length);
  for(let i=0;i<binary.length;i++)bytes[i]=binary.charCodeAt(i);
  return bytes;
}
function validCollectionId(data,id){return !id||data.collections.some(x=>x.id===id)}
function tags(v){const a=Array.isArray(v)?v:v==null?[]:String(v).split(',');return [...new Set(a.map(x=>String(x).trim().replace(/^#/,'').slice(0,30)).filter(Boolean))].slice(0,12)}
async function readSession(request,env){const cookie=request.headers.get('Cookie')||'',match=cookie.match(/(?:^|;\s*)redlighte_session=([^;]+)/);if(!match)return null;const raw=match[1],dot=raw.lastIndexOf('.');if(dot<1)return null;const payload=raw.slice(0,dot),sig=raw.slice(dot+1);try{const expected=await sign(payload,env.AUTH_SECRET);if(!timingSafeEqual(new TextEncoder().encode(sig),new TextEncoder().encode(expected)))return null;const data=JSON.parse(fromBase64(payload));if(!data?.id||!data?.username||!data?.exp||data.exp<Date.now())return null;return data}catch{return null}}
async function sign(value,secret){const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign']);const sig=await crypto.subtle.sign('HMAC',key,new TextEncoder().encode(value));return hex(new Uint8Array(sig))}
function timingSafeEqual(a,b){if(a.length!==b.length)return false;let x=0;for(let i=0;i<a.length;i++)x|=a[i]^b[i];return x===0}
function fromBase64(value){const binary=atob(value.replace(/\s/g,''));const bytes=new Uint8Array(binary.length);for(let i=0;i<binary.length;i++)bytes[i]=binary.charCodeAt(i);return new TextDecoder().decode(bytes)}
function hex(bytes){return[...bytes].map(x=>x.toString(16).padStart(2,'0')).join('')}
async function githubFile(env,path){const r=await fetch(`https://api.github.com/repos/${DATA_REPO}/contents/${path}?ref=main`,{headers:githubHeaders(env)});if(r.status===404)return null;if(!r.ok)throw new Error(`GitHub GET ${r.status}`);const x=await r.json();const bytes=Uint8Array.from(atob(x.content.replace(/\n/g,'')),c=>c.charCodeAt(0));return{sha:x.sha,content:new TextDecoder().decode(bytes)}}
async function githubWrite(env,path,data,sha,message){const content=toBase64(JSON.stringify(data,null,2));const r=await fetch(`https://api.github.com/repos/${DATA_REPO}/contents/${path}`,{method:'PUT',headers:{...githubHeaders(env),'Content-Type':'application/json'},body:JSON.stringify({message,content,branch:'main',...(sha?{sha}:{})})});if(!r.ok)throw new Error(`GitHub PUT ${r.status}: ${await r.text()}`)}
function githubHeaders(env){return{Authorization:`Bearer ${env.GITHUB_TOKEN}`,Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28','User-Agent':'Redlighte'}}
function toBase64(text){const bytes=new TextEncoder().encode(text);let s='';for(let i=0;i<bytes.length;i+=0x8000)s+=String.fromCharCode(...bytes.subarray(i,i+0x8000));return btoa(s)}
function clean(v,max){return typeof v==='string'?v.trim().slice(0,max):''}
function corsHeaders(request){const origin=request.headers.get('Origin');const allowed=origin&&/^https:\/\/(?:www\.)?redlighte\.ir$/.test(origin)?origin:'https://redlighte.ir';return{'Access-Control-Allow-Origin':allowed,'Access-Control-Allow-Credentials':'true','Access-Control-Allow-Headers':'Content-Type','Access-Control-Allow-Methods':'GET,POST,DELETE,OPTIONS','Vary':'Origin'}}
function json(data,status,headers){return new Response(JSON.stringify(data),{status,headers:{...headers,'Content-Type':'application/json','Cache-Control':'no-store'}})}