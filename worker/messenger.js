import { readSession } from './index-core.js';

const DATA_REPO='amirsepehr2020/redlighte-data';
const MAX_TEXT=4000;
const USERNAME=/^[a-z0-9][a-z0-9_.-]{2,31}$/;

export async function handleMessenger(request,env,ctx,url){
  const cors=headers(request);
  if(request.method==='OPTIONS')return new Response(null,{status:204,headers:cors});
  if(!env.MESSENGER_DB)return json({error:'Messenger storage is not configured.',code:'MESSENGER_NOT_CONFIGURED'},503,cors);
  const session=await readSession(request,env);
  if(!session?.id||!session?.username)return json({error:'Authentication required.',code:'UNAUTHORIZED'},401,cors);
  const user=session,db=env.MESSENGER_DB,p=url.pathname;
  try{
    if(p==='/api/messenger/profile'&&request.method==='GET')return currentProfile(env,db,user,cors);
    if(p==='/api/messenger/health'&&request.method==='GET')return json({ok:true,service:'messenger',storage:'ready'},200,cors);
    if(p==='/api/messenger/inbox'&&request.method==='GET')return inbox(db,user,cors,url.searchParams.get('archived')==='1');
    if(p==='/api/messenger/requests'&&request.method==='GET')return requests(db,user,cors);
    if(p==='/api/messenger/requests'&&request.method==='POST')return createRequest(request,env,db,user,cors);
    if(p==='/api/messenger/groups'&&request.method==='GET')return groups(db,user,cors);
    if(p==='/api/messenger/groups/invites'&&request.method==='GET')return groupInvites(db,user,cors);
    if(p==='/api/messenger/groups/invites'&&request.method==='GET')return groupInvites(db,user,cors);
    if(p==='/api/messenger/groups'&&request.method==='POST')return createGroup(request,db,user,cors);
    if(p==='/api/messenger/channel'&&request.method==='GET')return channel(env,db,cors);
    const userMatch=p.match(/^\/api\/messenger\/users\/([^/]+)$/);
    if(userMatch&&request.method==='GET')return lookupUser(env,db,user,decodeURIComponent(userMatch[1]),cors);
    const reqMatch=p.match(/^\/api\/messenger\/requests\/([^/]+)\/(accept|decline|block|delete|messages)$/);
    if(reqMatch){
      const id=reqMatch[1],action=reqMatch[2];
      if(action==='messages'&&request.method==='POST')return appendRequestMessage(request,db,user,id,cors);
      if(request.method==='POST')return decideRequest(db,user,id,action,cors);
    }
    const groupMembers=p.match(/^\/api\/messenger\/groups\/([^/]+)\/members(?:\/([^/]+))?$/);
    if(groupMembers&&request.method==='GET'&&!groupMembers[2])return groupMembersList(db,user,groupMembers[1],cors);
    if(groupMembers&&request.method==='DELETE'&&groupMembers[2])return removeGroupMember(db,user,groupMembers[1],groupMembers[2],cors);
    const groupInvite=p.match(/^\/api\/messenger\/groups\/([^/]+)\/invite$/);
    if(groupInvite&&request.method==='POST')return inviteGroup(request,env,db,user,groupInvite[1],cors);
    const convInvite=p.match(/^\/api\/messenger\/groups\/invites\/([^/]+)\/(accept|decline)$/);
    if(convInvite&&request.method==='POST')return decideGroupInvite(db,user,convInvite[1],convInvite[2],cors);
    const settings=p.match(/^\/api\/messenger\/conversations\/([^/]+)\/settings$/);
    if(settings&&(request.method==='GET'||request.method==='PUT'))return conversationSettings(request,db,user,settings[1],cors);
    const leave=p.match(/^\/api\/messenger\/conversations\/([^/]+)\/leave$/);
    if(leave&&request.method==='POST')return leaveConversation(db,user,leave[1],cors);
    const pins=p.match(/^\/api\/messenger\/conversations\/([^/]+)\/pins$/);
    if(pins&&request.method==='GET')return listPins(db,user,pins[1],cors);
    const groupEdit=p.match(/^\/api\/messenger\/groups\/([^/]+)$/);
    if(groupEdit&&request.method==='PATCH')return updateGroup(request,db,user,groupEdit[1],cors);
    const pin=p.match(/^\/api\/messenger\/conversations\/([^/]+)\/messages\/([^/]+)\/pin$/);
    if(pin&&(request.method==='POST'||request.method==='DELETE'))return pinMessage(db,user,pin[1],pin[2],request.method,cors);
    const messageItem=p.match(/^\/api\/messenger\/conversations\/([^/]+)\/messages\/([^/]+)$/);
    if(messageItem&&(request.method==='PATCH'||request.method==='DELETE'))return mutateMessage(request,db,user,messageItem[1],messageItem[2],cors);
    const messages=p.match(/^\/api\/messenger\/conversations\/([^/]+)\/messages$/);
    if(messages){
      if(request.method==='GET')return getMessages(db,user,messages[1],url.searchParams.get('q')||'',cors);
      if(request.method==='POST')return sendMessage(request,env,db,user,messages[1],cors);
    }
    const ws=p.match(/^\/api\/messenger\/conversations\/([^/]+)\/ws$/);
    if(ws&&request.headers.get('Upgrade')==='websocket')return connectConversation(request,env,db,user,ws[1]);
    return json({error:'Not found.'},404,cors);
  }catch(e){console.error('MESSENGER_API_ERROR',e);return json({error:'Messenger request failed.',code:'MESSENGER_INTERNAL_ERROR'},500,cors)}
}

async function inbox(db,user,cors,archived=false){
 const r=await db.prepare(`SELECT c.id,c.type,c.icon,
 CASE WHEN c.type='direct' THEN (SELECT cm2.username FROM conversation_members cm2 WHERE cm2.conversation_id=c.id AND cm2.user_id<>? LIMIT 1) END AS peerUsername,
 CASE WHEN c.type='direct' THEN (SELECT u.avatar FROM conversation_members cm2 LEFT JOIN users u ON u.user_id=cm2.user_id WHERE cm2.conversation_id=c.id AND cm2.user_id<>? LIMIT 1) END AS peerAvatar,
 COALESCE(c.title,(SELECT COALESCE(u.display_name,cm2.username) FROM conversation_members cm2 LEFT JOIN users u ON u.user_id=cm2.user_id WHERE cm2.conversation_id=c.id AND cm2.user_id<>? LIMIT 1),'گفتگو') AS title,
 c.created_at,c.updated_at,
 (SELECT body FROM messages m WHERE m.conversation_id=c.id AND m.deleted_at IS NULL ORDER BY m.created_at DESC LIMIT 1) lastMessage,
 (SELECT created_at FROM messages m WHERE m.conversation_id=c.id AND m.deleted_at IS NULL ORDER BY m.created_at DESC LIMIT 1) lastMessageAt,
 (SELECT COUNT(*) FROM messages unread WHERE unread.conversation_id=c.id AND unread.deleted_at IS NULL AND unread.sender_id<>cm.user_id AND (cm.last_read_at IS NULL OR unread.created_at>cm.last_read_at)) AS unreadCount,
 (SELECT COUNT(*) FROM conversation_members gm WHERE gm.conversation_id=c.id) AS memberCount
 FROM conversations c JOIN conversation_members cm ON cm.conversation_id=c.id LEFT JOIN conversation_user_settings us ON us.conversation_id=c.id AND us.user_id=cm.user_id
 WHERE cm.user_id=? AND COALESCE(us.archived,0)=? ORDER BY COALESCE(lastMessageAt,c.updated_at) DESC LIMIT 100`).bind(user.id,user.id,user.id,user.id,archived?1:0).all();
 return json({conversations:(r.results||[]).map(x=>({id:x.id,type:x.type,title:x.title||'',icon:x.icon||null,peerUsername:x.peerUsername||null,peerAvatar:validAvatar(x.peerAvatar),lastMessage:x.lastMessage||'',updatedAt:x.lastMessageAt||x.updated_at,unreadCount:Number(x.unreadCount)||0,memberCount:Number(x.memberCount)||0}))},200,cors)
}
async function readPublicProfile(env,username){
 const r=await fetch(`https://api.github.com/repos/${DATA_REPO}/contents/users/${encodeURIComponent(username)}/data.json?ref=main`,{headers:gh(env)});
 if(r.status===404)return null;if(!r.ok)throw new Error('Account directory unavailable.');
 const x=await r.json(),raw=atob(x.content.replace(/\n/g,'')),bytes=Uint8Array.from(raw,ch=>ch.charCodeAt(0)),data=JSON.parse(new TextDecoder().decode(bytes));
 if(!data?.user?.id)return null;
 return {id:data.user.id,username:data.user.username,name:data.user.name,avatar:validAvatar(data.settings?.avatar)};
}
async function cachePublicProfile(db,profile){
 const now=Date.now();
 await db.prepare('INSERT INTO users(user_id,username,display_name,avatar,created_at) VALUES(?,?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET username=excluded.username,display_name=excluded.display_name,avatar=excluded.avatar')
 .bind(profile.id,profile.username,profile.name||profile.username,profile.avatar,now).run();
}
async function currentProfile(env,db,user,cors){
 const profile=await readPublicProfile(env,user.username);
 if(!profile||profile.id!==user.id)return json({error:'Account profile not found.'},404,cors);
 await cachePublicProfile(db,profile);
 return json({user:profile},200,cors);
}
async function lookupUser(env,db,current,username,cors){
 const u=username.replace(/^@/,'').toLowerCase();if(!USERNAME.test(u))return json({error:'Invalid username.'},400,cors);if(u===current.username)return json({user:null},200,cors);
 const profile=await readPublicProfile(env,u);
 if(profile)await cachePublicProfile(db,profile);
 return json({user:profile},200,cors)
}
async function createRequest(req,env,db,user,cors){
 const b=await body(req),username=String(b.username||'').trim().replace(/^@/,'').toLowerCase(),text=cleanText(b.text);
 if(!USERNAME.test(username)||!text)return json({error:'Username and a text message are required.'},400,cors);
 const targetRes=await fetch(`https://api.github.com/repos/${DATA_REPO}/contents/users/${encodeURIComponent(username)}/data.json?ref=main`,{headers:gh(env)});
 if(!targetRes.ok)return json({error:'User not found.'},404,cors);
 const x=await targetRes.json(),raw=atob(x.content.replace(/\n/g,'')),targetData=JSON.parse(new TextDecoder().decode(Uint8Array.from(raw,ch=>ch.charCodeAt(0)))),target=targetData.user,targetAvatar=validAvatar(targetData.settings?.avatar);
 if(!target?.id||target.id===user.id)return json({error:'Invalid recipient.'},400,cors);
 const blocked=await db.prepare('SELECT 1 FROM blocks WHERE (blocker_id=? AND blocked_id=?) OR (blocker_id=? AND blocked_id=?)').bind(user.id,target.id,target.id,user.id).first();
 if(blocked)return json({error:'This conversation is unavailable.'},403,cors);
 const existing=await db.prepare(`SELECT c.id FROM conversations c JOIN conversation_members a ON a.conversation_id=c.id JOIN conversation_members z ON z.conversation_id=c.id WHERE c.type='direct' AND a.user_id=? AND z.user_id=?`).bind(user.id,target.id).first();
 if(existing)return json({conversationId:existing.id,status:'accepted'},200,cors);
 const old=await db.prepare('SELECT id,status FROM message_requests WHERE sender_id=? AND recipient_id=?').bind(user.id,target.id).first();
 if(old?.status==='pending')return json({requestId:old.id,status:'pending'},200,cors);
 const reverse=await db.prepare("SELECT id,status FROM message_requests WHERE sender_id=? AND recipient_id=? AND status='pending'").bind(target.id,user.id).first();
 if(reverse)return json({requestId:reverse.id,status:'incoming_pending',message:'This user has already requested to message you.'},200,cors);
 const id=old?.id||crypto.randomUUID(),now=Date.now();
 const selfProfile=await db.prepare('SELECT avatar FROM users WHERE user_id=?').bind(user.id).first();
 await db.prepare(`INSERT INTO users(user_id,username,display_name,avatar,created_at) VALUES(?,?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET username=excluded.username,display_name=excluded.display_name`).bind(user.id,user.username,user.name,selfProfile?.avatar||null,now).run();
 await db.prepare(`INSERT INTO users(user_id,username,display_name,avatar,created_at) VALUES(?,?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET username=excluded.username,display_name=excluded.display_name,avatar=excluded.avatar`).bind(target.id,target.username,target.name,targetAvatar,now).run();
 if(old)await db.prepare("UPDATE message_requests SET status='pending',initial_message=?,created_at=?,updated_at=?,conversation_id=NULL WHERE id=?").bind(text,now,now,id).run();
 else await db.prepare('INSERT INTO message_requests(id,sender_id,sender_username,recipient_id,recipient_username,initial_message,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?)').bind(id,user.id,user.username,target.id,target.username,text,now,now).run();
 return json({requestId:id,status:'pending'},old?200:201,cors)
}
async function requests(db,user,cors){
 const r=await db.prepare(`SELECT r.id,r.sender_id,r.sender_username,r.recipient_id,r.recipient_username,r.status,r.initial_message,r.created_at,r.updated_at,COALESCE(s.display_name,r.sender_username) AS sender_name,s.avatar AS sender_avatar,COALESCE(t.display_name,r.recipient_username) AS recipient_name,t.avatar AS recipient_avatar FROM message_requests r LEFT JOIN users s ON s.user_id=r.sender_id LEFT JOIN users t ON t.user_id=r.recipient_id WHERE (r.recipient_id=? AND r.status='pending') OR (r.sender_id=? AND r.status='pending') ORDER BY r.created_at DESC LIMIT 100`).bind(user.id,user.id).all();
 return json({requests:r.results||[]},200,cors)
}
async function decideRequest(db,user,id,action,cors){
 const r=await db.prepare('SELECT * FROM message_requests WHERE id=? AND recipient_id=?').bind(id,user.id).first();
 if(!r)return json({error:'Request not found.'},404,cors);if(r.status!=='pending')return json({error:'Request already handled.'},409,cors);
 const now=Date.now();
 if(action==='accept'){
  const conv=crypto.randomUUID();
  const pendingMessages=await db.prepare('SELECT sender_id,body,created_at FROM message_request_messages WHERE request_id=? ORDER BY created_at ASC').bind(id).all();
  const inserts=[db.prepare("UPDATE message_requests SET status='accepted',updated_at=?,conversation_id=? WHERE id=? AND recipient_id=? AND status='pending'").bind(now,conv,id,user.id),db.prepare("INSERT INTO conversations(id,type,created_by,created_at,updated_at) VALUES(?,'direct',?,?,?)").bind(conv,r.sender_id,now,now),db.prepare("INSERT INTO conversation_members(conversation_id,user_id,username,role,joined_at) VALUES(?,?,?,'member',?),(?,?,?,'member',?)").bind(conv,r.sender_id,r.sender_username,now,conv,r.recipient_id,r.recipient_username,now),db.prepare("INSERT INTO messages(id,conversation_id,sender_id,sender_username,body,created_at) VALUES(?,?,?,?,?,?)").bind(crypto.randomUUID(),conv,r.sender_id,r.sender_username,r.initial_message,r.created_at)];
  for(const m of pendingMessages.results||[]){const sender=m.sender_id===r.sender_id?{id:r.sender_id,username:r.sender_username}:{id:r.recipient_id,username:r.recipient_username};inserts.push(db.prepare("INSERT INTO messages(id,conversation_id,sender_id,sender_username,body,created_at) VALUES(?,?,?,?,?,?)").bind(crypto.randomUUID(),conv,sender.id,sender.username,m.body,m.created_at))}
  await db.batch(inserts);
  return json({ok:true,status:'accepted',conversationId:conv},200,cors)
 }
 if(action==='block'){
  await db.batch([db.prepare("UPDATE message_requests SET status='blocked',updated_at=? WHERE id=?").bind(now,id),db.prepare('INSERT OR IGNORE INTO blocks(blocker_id,blocked_id,created_at) VALUES(?,?,?)').bind(user.id,r.sender_id,now)]);
 }else await db.prepare('UPDATE message_requests SET status=?,updated_at=? WHERE id=?').bind(action==='decline'?'declined':'deleted',now,id).run();
 return json({ok:true,status:action},200,cors)
}
async function appendRequestMessage(req,db,user,id,cors){
 const text=cleanText((await body(req)).text);if(!text)return json({error:'Message is required.'},400,cors);
 const r=await db.prepare("SELECT * FROM message_requests WHERE id=? AND status='pending' AND sender_id=?").bind(id,user.id).first();
 if(!r)return json({error:'Pending request not found.'},404,cors);
 const now=Date.now();await db.prepare('INSERT INTO message_request_messages(id,request_id,sender_id,body,created_at) VALUES(?,?,?,?,?)').bind(crypto.randomUUID(),id,user.id,text,now).run();await db.prepare('UPDATE message_requests SET updated_at=? WHERE id=?').bind(now,id).run();return json({ok:true,createdAt:now},201,cors)
}
async function groupInvites(db,user,cors){const r=await db.prepare("SELECT id,conversation_id AS conversationId,invited_by AS invitedBy,created_at AS createdAt FROM groups_invites WHERE invited_user_id=? AND status='pending' ORDER BY created_at DESC LIMIT 100").bind(user.id).all();return json({invites:r.results||[]},200,cors)}
async function groups(db,user,cors){
 const r=await db.prepare("SELECT c.id,c.title,c.icon,c.created_at,(SELECT COUNT(*) FROM conversation_members gm WHERE gm.conversation_id=c.id) AS memberCount FROM conversations c JOIN conversation_members m ON m.conversation_id=c.id WHERE c.type='group' AND m.user_id=? ORDER BY c.updated_at DESC LIMIT 100").bind(user.id).all();return json({groups:(r.results||[]).map(x=>({...x,memberCount:Number(x.memberCount)||0}))},200,cors)
}
async function createGroup(req,db,user,cors){
 const b=await body(req),title=String(b.title||'').trim().slice(0,80);if(!title)return json({error:'Group name is required.'},400,cors);
 const id=crypto.randomUUID(),now=Date.now();await db.batch([
 db.prepare("INSERT INTO conversations(id,type,title,created_by,created_at,updated_at) VALUES(?,'group',?,?,?,?)").bind(id,title,user.id,now,now),
 db.prepare("INSERT INTO conversation_members(conversation_id,user_id,username,role,joined_at) VALUES(?,?,?,'owner',?)").bind(id,user.id,user.username,now),
 db.prepare("INSERT INTO users(user_id,username,display_name,created_at) VALUES(?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET username=excluded.username,display_name=excluded.display_name").bind(user.id,user.username,user.name,now)
 ]);return json({group:{id,title},ok:true},201,cors)
}
async function updateGroup(req,db,user,id,cors){const b=await body(req),title=String(b.title||'').trim().slice(0,80),icons=['🎉','🌟','🎮','💬','🚀','🎵','📚','❤️','⚡','🌿','🛠️'];const icon=b.icon===undefined?undefined:String(b.icon).slice(0,8);if(b.title!==undefined&&!title)return json({error:'Group name is required.'},400,cors);if(icon!==undefined&&!icons.includes(icon))return json({error:'Invalid group icon.'},400,cors);if(b.title===undefined&&b.icon===undefined)return json({error:'No group changes provided.'},400,cors);const member=await db.prepare("SELECT cm.role FROM conversation_members cm JOIN conversations c ON c.id=cm.conversation_id WHERE cm.conversation_id=? AND cm.user_id=? AND c.type='group'").bind(id,user.id).first();if(!member)return json({error:'Group not found.'},404,cors);if(!['owner','admin'].includes(member.role))return json({error:'Only group admins can edit group details.'},403,cors);await db.prepare('UPDATE conversations SET title=COALESCE(?,title),icon=COALESCE(?,icon),updated_at=? WHERE id=?').bind(title||null,icon===undefined?null:icon,Date.now(),id).run();return json({ok:true,title:title||undefined,icon},200,cors)}
async function inviteGroup(req,env,db,user,id,cors){
 const b=await body(req),username=String(b.username||'').trim().replace(/^@/,'').toLowerCase();if(!USERNAME.test(username))return json({error:'Invalid username.'},400,cors);
 const role=await db.prepare("SELECT role FROM conversation_members WHERE conversation_id=? AND user_id=?").bind(id,user.id).first();if(!role||!['owner','admin'].includes(role.role))return json({error:'Only group admins can invite members.'},403,cors);
 const r=await fetch(`https://api.github.com/repos/${DATA_REPO}/contents/users/${encodeURIComponent(username)}/data.json?ref=main`,{headers:gh(env)});if(!r.ok)return json({error:'User not found.'},404,cors);
 const x=await r.json(),raw=atob(x.content.replace(/\n/g,'')),targetData=JSON.parse(new TextDecoder().decode(Uint8Array.from(raw,c=>c.charCodeAt(0)))),target=targetData.user;
 if(!target?.id)return json({error:'User not found.'},404,cors);
 await db.prepare('INSERT INTO users(user_id,username,display_name,avatar,created_at) VALUES(?,?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET username=excluded.username,display_name=excluded.display_name,avatar=excluded.avatar').bind(target.id,target.username,target.name||target.username,validAvatar(targetData.settings?.avatar),Date.now()).run();
 const inviteId=crypto.randomUUID();await db.prepare('INSERT OR IGNORE INTO groups_invites(id,conversation_id,invited_user_id,invited_username,invited_by,created_at) VALUES(?,?,?,?,?,?)').bind(inviteId,id,target.id,target.username,user.id,Date.now()).run();return json({ok:true,inviteId},201,cors)
}
async function decideGroupInvite(db,user,id,action,cors){
 const inv=await db.prepare("SELECT * FROM groups_invites WHERE id=? AND invited_user_id=? AND status='pending'").bind(id,user.id).first();if(!inv)return json({error:'Invitation not found.'},404,cors);
 if(action==='accept'){await db.batch([db.prepare("UPDATE groups_invites SET status='accepted' WHERE id=?").bind(id),db.prepare("INSERT OR IGNORE INTO conversation_members(conversation_id,user_id,username,role,joined_at) VALUES(?,?,?,'member',?)").bind(inv.conversation_id,user.id,user.username,Date.now())]);}
 else await db.prepare("UPDATE groups_invites SET status='declined' WHERE id=?").bind(id).run();return json({ok:true,status:action},200,cors)
}
async function getMessages(db,user,id,q,cors){
 const member=await db.prepare('SELECT 1 FROM conversation_members WHERE conversation_id=? AND user_id=?').bind(id,user.id).first();if(!member)return json({error:'Conversation not found.'},404,cors);
 const now=Date.now();await db.prepare('UPDATE conversation_members SET last_read_at=? WHERE conversation_id=? AND user_id=?').bind(now,id,user.id).run();
 const r=q.trim()
  ? await db.prepare('SELECT m.id,m.sender_id AS senderId,m.sender_username AS senderUsername,COALESCE(u.display_name,m.sender_username) AS senderName,u.avatar AS senderAvatar,m.body AS text,m.created_at AS createdAt,m.edited_at AS editedAt,mr.reply_to_message_id AS replyToId FROM messages m LEFT JOIN users u ON u.user_id=m.sender_id LEFT JOIN message_replies mr ON mr.message_id=m.id WHERE m.conversation_id=? AND m.deleted_at IS NULL AND m.body LIKE ? ORDER BY m.created_at DESC LIMIT 100').bind(id,'%'+q.trim().slice(0,100)+'%').all()
  : await db.prepare('SELECT m.id,m.sender_id AS senderId,m.sender_username AS senderUsername,COALESCE(u.display_name,m.sender_username) AS senderName,u.avatar AS senderAvatar,m.body AS text,m.created_at AS createdAt,m.edited_at AS editedAt,mr.reply_to_message_id AS replyToId FROM messages m LEFT JOIN users u ON u.user_id=m.sender_id LEFT JOIN message_replies mr ON mr.message_id=m.id WHERE m.conversation_id=? AND m.deleted_at IS NULL ORDER BY m.created_at DESC LIMIT 100').bind(id).all();
 return json({messages:(r.results||[]).reverse()},200,cors)
}
async function sendMessage(req,env,db,user,id,cors){
 const b=await body(req),text=cleanText(b.text),nonce=typeof b.clientNonce==='string'?b.clientNonce.slice(0,80):null,replyToId=typeof b.replyToId==='string'?b.replyToId:null;if(!text)return json({error:'Message is required.'},400,cors);
 const member=await db.prepare('SELECT c.type,c.official FROM conversations c JOIN conversation_members m ON m.conversation_id=c.id WHERE c.id=? AND m.user_id=?').bind(id,user.id).first();if(!member)return json({error:'Conversation not found.'},404,cors);
 if(member.type==='channel'&&member.official)return json({error:'Official channel is read-only.'},403,cors);
 if(nonce){const prior=await db.prepare('SELECT id,conversation_id AS conversationId,sender_id AS senderId,sender_username AS senderUsername,body AS text,created_at AS createdAt FROM messages WHERE sender_id=? AND client_nonce=?').bind(user.id,nonce).first();if(prior)return json({ok:true,message:prior,replayed:true},200,cors)}
 if(replyToId){const parent=await db.prepare('SELECT 1 FROM messages WHERE id=? AND conversation_id=? AND deleted_at IS NULL').bind(replyToId,id).first();if(!parent)return json({error:'Reply target not found.'},404,cors)}
 const mid=crypto.randomUUID(),now=Date.now();await db.prepare('INSERT INTO messages(id,conversation_id,sender_id,sender_username,body,created_at,client_nonce) VALUES(?,?,?,?,?,?,?)').bind(mid,id,user.id,user.username,text,now,nonce).run();if(replyToId)await db.prepare('INSERT INTO message_replies(message_id,reply_to_message_id) VALUES(?,?)').bind(mid,replyToId).run();await db.prepare('UPDATE conversations SET updated_at=? WHERE id=?').bind(now,id).run();
 const senderProfile=await db.prepare('SELECT display_name AS senderName,avatar AS senderAvatar FROM users WHERE user_id=?').bind(user.id).first();
 const message={id:mid,conversationId:id,senderId:user.id,senderUsername:user.username,senderName:senderProfile?.senderName||user.name,senderAvatar:validAvatar(senderProfile?.senderAvatar),text,createdAt:now};
 try{const stub=env.CONVERSATIONS.get(env.CONVERSATIONS.idFromName('messenger:'+id));await stub.fetch('https://conversation-context.internal/messenger/broadcast',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({type:'MESSAGE',message})})}catch(e){console.error('MESSENGER_BROADCAST_ERROR',e)}
 return json({ok:true,message},201,cors)
}
async function groupMembersList(db,user,id,cors){
 const access=await db.prepare("SELECT 1 FROM conversation_members cm JOIN conversations c ON c.id=cm.conversation_id WHERE cm.conversation_id=? AND cm.user_id=? AND c.type='group'").bind(id,user.id).first();if(!access)return json({error:'Group not found.'},404,cors);
 const r=await db.prepare('SELECT cm.user_id AS id,cm.username,COALESCE(u.display_name,cm.username) AS name,u.avatar,cm.role,cm.joined_at AS joinedAt FROM conversation_members cm LEFT JOIN users u ON u.user_id=cm.user_id WHERE cm.conversation_id=? ORDER BY cm.joined_at').bind(id).all();return json({members:r.results||[]},200,cors)
}
async function removeGroupMember(db,user,id,targetId,cors){
 const actor=await db.prepare("SELECT role FROM conversation_members WHERE conversation_id=? AND user_id=?").bind(id,user.id).first();if(!actor||!['owner','admin'].includes(actor.role))return json({error:'Only group admins can remove members.'},403,cors);
 const target=await db.prepare('SELECT role FROM conversation_members WHERE conversation_id=? AND user_id=?').bind(id,targetId).first();if(!target)return json({error:'Member not found.'},404,cors);if(target.role==='owner')return json({error:'Transfer ownership before removing the owner.'},409,cors);
 await db.prepare('DELETE FROM conversation_members WHERE conversation_id=? AND user_id=?').bind(id,targetId).run();return json({ok:true},200,cors)
}
async function leaveConversation(db,user,id,cors){
 const c=await db.prepare("SELECT type FROM conversations WHERE id=?").bind(id).first();if(!c||c.type!=='group')return json({error:'Only group conversations can be left.'},400,cors);
 const member=await db.prepare('SELECT role FROM conversation_members WHERE conversation_id=? AND user_id=?').bind(id,user.id).first();if(!member)return json({error:'Group not found.'},404,cors);
 if(member.role==='owner'){const successor=await db.prepare("SELECT user_id FROM conversation_members WHERE conversation_id=? AND user_id<>? ORDER BY CASE role WHEN 'admin' THEN 0 ELSE 1 END,joined_at LIMIT 1").bind(id,user.id).first();if(successor)await db.prepare("UPDATE conversation_members SET role='owner' WHERE conversation_id=? AND user_id=?").bind(id,successor.user_id).run();else await db.prepare('DELETE FROM conversations WHERE id=?').bind(id).run()}
 await db.prepare('DELETE FROM conversation_members WHERE conversation_id=? AND user_id=?').bind(id,user.id).run();return json({ok:true},200,cors)
}
async function conversationSettings(req,db,user,id,cors){
 const member=await db.prepare('SELECT 1 FROM conversation_members WHERE conversation_id=? AND user_id=?').bind(id,user.id).first();if(!member)return json({error:'Conversation not found.'},404,cors);
 if(req.method==='GET'){const v=await db.prepare('SELECT archived,muted FROM conversation_user_settings WHERE conversation_id=? AND user_id=?').bind(id,user.id).first();return json({archived:Boolean(v?.archived),muted:Boolean(v?.muted)},200,cors)}
 const b=await body(req);await db.prepare('INSERT INTO conversation_user_settings(conversation_id,user_id,archived,muted) VALUES(?,?,?,?) ON CONFLICT(conversation_id,user_id) DO UPDATE SET archived=excluded.archived,muted=excluded.muted').bind(id,user.id,b.archived?1:0,b.muted?1:0).run();return json({ok:true},200,cors)
}
async function listPins(db,user,id,cors){
 const member=await db.prepare('SELECT 1 FROM conversation_members WHERE conversation_id=? AND user_id=?').bind(id,user.id).first();if(!member)return json({error:'Conversation not found.'},404,cors);
 const r=await db.prepare('SELECT m.id,m.body AS text,m.sender_username AS senderUsername,m.created_at AS createdAt,p.pinned_at AS pinnedAt FROM pinned_messages p JOIN messages m ON m.id=p.message_id WHERE p.conversation_id=? AND m.deleted_at IS NULL ORDER BY p.pinned_at DESC LIMIT 50').bind(id).all();return json({pins:r.results||[]},200,cors)
}
async function pinMessage(db,user,conversationId,messageId,method,cors){
 const member=await db.prepare("SELECT cm.role,c.type FROM conversation_members cm JOIN conversations c ON c.id=cm.conversation_id WHERE cm.conversation_id=? AND cm.user_id=?").bind(conversationId,user.id).first();if(!member)return json({error:'Conversation not found.'},404,cors);
 if(member.type==='group'&&!['owner','admin'].includes(member.role))return json({error:'Only group admins can pin messages.'},403,cors);
 const msg=await db.prepare('SELECT 1 FROM messages WHERE id=? AND conversation_id=? AND deleted_at IS NULL').bind(messageId,conversationId).first();if(!msg)return json({error:'Message not found.'},404,cors);
 if(method==='POST')await db.prepare('INSERT OR IGNORE INTO pinned_messages(conversation_id,message_id,pinned_by,pinned_at) VALUES(?,?,?,?)').bind(conversationId,messageId,user.id,Date.now()).run();else await db.prepare('DELETE FROM pinned_messages WHERE conversation_id=? AND message_id=?').bind(conversationId,messageId).run();return json({ok:true,pinned:method==='POST'},200,cors)
}
async function mutateMessage(req,db,user,conversationId,messageId,cors){
 const member=await db.prepare('SELECT 1 FROM conversation_members WHERE conversation_id=? AND user_id=?').bind(conversationId,user.id).first();if(!member)return json({error:'Conversation not found.'},404,cors);
 const message=await db.prepare('SELECT id,sender_id FROM messages WHERE id=? AND conversation_id=? AND deleted_at IS NULL').bind(messageId,conversationId).first();if(!message)return json({error:'Message not found.'},404,cors);
 if(message.sender_id!==user.id)return json({error:'Only the sender can change this message.'},403,cors);
 if(req.method==='DELETE'){await db.prepare('UPDATE messages SET deleted_at=? WHERE id=?').bind(Date.now(),messageId).run();return json({ok:true,deleted:true},200,cors)}
 const text=cleanText((await body(req)).text);if(!text)return json({error:'Message text is required.'},400,cors);
 await db.prepare('UPDATE messages SET body=?,edited_at=? WHERE id=?').bind(text,Date.now(),messageId).run();return json({ok:true,edited:true},200,cors)
}
async function channel(env,db,cors){
 const c=await db.prepare("SELECT id,title FROM conversations WHERE type='channel' AND official=1 LIMIT 1").first();
 try{
  const response=await fetch(`https://api.github.com/repos/sepehrirl/redlighte/contents/messenger/official-channel.json?ref=main`,{headers:gh(env)});
  if(response.ok){const file=await response.json(),raw=atob(file.content.replace(/\n/g,'')),feed=JSON.parse(new TextDecoder().decode(Uint8Array.from(raw,ch=>ch.charCodeAt(0))));const posts=Array.isArray(feed.posts)?feed.posts.filter(p=>typeof p.body==='string').slice(0,100).map(p=>({id:String(p.id||''),body:p.body.slice(0,10000),publishedAt:Number(p.publishedAt)||Date.now()})):[];return json({channel:feed.channel||c,posts},200,cors)}
 }catch(error){console.error('MESSENGER_CHANNEL_REPO_ERROR',error)}
 if(!c)return json({channel:null,posts:[]},200,cors);
 const r=await db.prepare('SELECT id,body,published_at AS publishedAt FROM official_posts ORDER BY published_at DESC LIMIT 50').all();return json({channel:c,posts:r.results||[]},200,cors)
}
async function connectConversation(req,env,db,user,id){
 if(!env.CONVERSATIONS)return json({error:'Realtime service is not configured.'},503,headers(req));
 const member=await db.prepare('SELECT 1 FROM conversation_members WHERE conversation_id=? AND user_id=?').bind(id,user.id).first();if(!member)return json({error:'Conversation not found.'},404,headers(req));
 const stub=env.CONVERSATIONS.get(env.CONVERSATIONS.idFromName('messenger:'+id));return stub.fetch(new Request('https://conversation-context.internal/messenger/ws',{headers:{Upgrade:'websocket','X-User-Id':user.id}}))
}
async function body(req){return await req.json().catch(()=>({}))}
function cleanText(v){return typeof v==='string'?v.trim().slice(0,MAX_TEXT):''}
function validAvatar(v){return typeof v==='string'&&/^[A-Z]$/.test(v)?v:null}
function gh(env){return{Authorization:`Bearer ${env.GITHUB_TOKEN}`,Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28','User-Agent':'Redlighte-Messenger'}}
function headers(req){const o=req.headers.get('Origin');return{'Access-Control-Allow-Origin':o&&/^https:\/\/(?:www\.)?redlighte\.ir$/.test(o)?o:'https://redlighte.ir','Access-Control-Allow-Credentials':'true','Access-Control-Allow-Headers':'Content-Type','Access-Control-Allow-Methods':'GET,POST,PUT,PATCH,DELETE,OPTIONS','Cache-Control':'no-store','Vary':'Origin'}}
function json(data,status=200,h={}){return new Response(JSON.stringify(data),{status,headers:{...h,'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'}})}

