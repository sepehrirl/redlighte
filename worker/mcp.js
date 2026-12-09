import core, { readSession, createMcpSessionCookie } from './index-core.js';
import { getMemory, addManualMemory, deleteMemory } from './memory.js';
import { handleMcpJsonRpc, MCP_TOOLS } from './mcp-protocol.js';
import { base64url, hashSecret, normalizeScopes, hasRequiredScopes, parseBearerToken, safeEqual, verifyPkce } from './mcp-security.js';

const ORIGIN = 'https://redlighte.ir';
const RESOURCE = ORIGIN;
const CODE_TTL = 300;
const ACCESS_TTL = 900;
const REFRESH_TTL = 2592000;
const MAX_BODY = 98304;
const SCOPES = ['profile', 'settings:read', 'settings:write', 'chats:read', 'chats:write', 'memory:read', 'memory:write'];

export async function handleMcp(request, env, url = new URL(request.url)) {
  const path = url.pathname;
  if (path === '/.well-known/oauth-protected-resource') return json({
    resource: RESOURCE, authorization_servers: [ORIGIN],
    bearer_methods_supported: ['header'], scopes_supported: SCOPES
  });
  if (path === '/.well-known/oauth-authorization-server') return json({
    issuer: ORIGIN, authorization_endpoint: ORIGIN + '/oauth/authorize',
    token_endpoint: ORIGIN + '/oauth/token', registration_endpoint: ORIGIN + '/oauth/register',
    revocation_endpoint: ORIGIN + '/oauth/revoke', response_types_supported: ['code'],
    response_modes_supported: ['query'], grant_types_supported: ['authorization_code', 'refresh_token'],
    token_endpoint_auth_methods_supported: ['none'], code_challenge_methods_supported: ['S256'],
    scopes_supported: SCOPES, authorization_response_iss_parameter_supported: false
  });
  if (path === '/oauth/register' && request.method === 'POST') return registerClient(request, env);
  if (path === '/oauth/authorize' && request.method === 'GET') return authorize(request, env, url);
  if (path === '/oauth/authorize/consent' && request.method === 'POST') return consent(request, env);
  if (path === '/oauth/token' && request.method === 'POST') return token(request, env);
  if (path === '/oauth/revoke' && request.method === 'POST') return revoke(request, env);
  if (path === '/mcp') return mcpEndpoint(request, env);
  return null;
}

async function registerClient(request, env) {
  const db = env.OAUTH_DB;
  if (!db) return oauthError('server_error', 'OAuth storage unavailable.', 503);
  const body = await readJsonLimited(request, 16384);
  const redirects = Array.isArray(body?.redirect_uris) ? [...new Set(body.redirect_uris)] : [];
  if (!redirects.length || redirects.length > 5 || redirects.some(uri => !allowedRedirect(uri))) {
    return oauthError('invalid_redirect_uri', 'Only approved HTTPS ChatGPT redirect URIs are accepted.');
  }
  const grants = Array.isArray(body.grant_types) ? body.grant_types : ['authorization_code', 'refresh_token'];
  const responses = Array.isArray(body.response_types) ? body.response_types : ['code'];
  if (!grants.includes('authorization_code') || !grants.includes('refresh_token') || grants.some(x => !['authorization_code', 'refresh_token'].includes(x)) ||
      !responses.includes('code') || responses.some(x => x !== 'code') ||
      (body.token_endpoint_auth_method && body.token_endpoint_auth_method !== 'none')) {
    return oauthError('invalid_client_metadata', 'Only public authorization-code clients using PKCE are supported.');
  }
  const clientId = 'rlc_' + base64url(crypto.getRandomValues(new Uint8Array(24)));
  const name = clean(body.client_name || 'ChatGPT MCP client', 100);
  try {
    await db.prepare('INSERT INTO oauth_clients (client_id,client_name,redirect_uris_json,grant_types_json,response_types_json,token_endpoint_auth_method,created_at) VALUES (?,?,?,?,?,?,?)')
      .bind(clientId, name, JSON.stringify(redirects), JSON.stringify(grants), JSON.stringify(responses), 'none', now()).run();
  } catch (error) {
    console.error('MCP_DCR_ERROR', error?.message || error);
    return oauthError('server_error', 'Client registration failed.', 500);
  }
  return json({ client_id: clientId, client_name: name, redirect_uris: redirects, grant_types: grants, response_types: responses, token_endpoint_auth_method: 'none' }, 201);
}

async function authorize(request, env, url) {
  const db = env.OAUTH_DB;
  if (!db) return new Response('OAuth storage unavailable.', { status: 503 });
  const p = url.searchParams;
  const clientId = p.get('client_id') || '';
  const redirectUri = p.get('redirect_uri') || '';
  const client = await db.prepare('SELECT * FROM oauth_clients WHERE client_id = ?').bind(clientId).first();
  if (!client || !jsonArray(client.redirect_uris_json).includes(redirectUri) || !allowedRedirect(redirectUri)) {
    return new Response('Invalid OAuth client or redirect URI.', { status: 400 });
  }
  const challenge = p.get('code_challenge') || '';
  const state = p.get('state') || '';
  const scopes = (p.get('scope') || 'profile chats:read chats:write').split(/\s+/).filter(Boolean);
  if (p.get('response_type') !== 'code' || p.get('code_challenge_method') !== 'S256' ||
      !/^[A-Za-z0-9_-]{43}$/.test(challenge) || state.length < 8 || state.length > 512 ||
      p.get('resource') !== RESOURCE || !scopes.length || scopes.some(s => !SCOPES.includes(s))) {
    return new Response('Invalid OAuth authorization request.', { status: 400 });
  }
  const session = await readSession(request, env);
  if (!session) return Response.redirect(ORIGIN + '/account/?next=' + encodeURIComponent(url.pathname + url.search), 302);
  const requestId = crypto.randomUUID();
  const csrf = base64url(crypto.getRandomValues(new Uint8Array(32)));
  await db.prepare('INSERT INTO oauth_authorization_requests (request_id,client_id,redirect_uri,state,scope,code_challenge,code_challenge_method,resource,csrf_hash,expires_at,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)')
    .bind(requestId, clientId, redirectUri, state, normalizeScopes(scopes).join(' '), challenge, 'S256', RESOURCE,
      await hashSecret(csrf), now() + 600, now()).run();
  return html(consentHtml(requestId, csrf, client.client_name, scopes, session.name || session.username));
}

async function consent(request, env) {
  const db = env.OAUTH_DB;
  if (!db) return new Response('OAuth storage unavailable.', { status: 503 });
  const session = await readSession(request, env);
  if (!session) return Response.redirect(ORIGIN + '/account/', 302);
  if (Number(request.headers.get('content-length') || 0) > 8192) return new Response('Consent request too large.', { status: 413 });
  const form = await request.formData();
  const requestId = String(form.get('request_id') || '');
  const csrf = String(form.get('csrf') || '');
  const decision = String(form.get('decision') || '');
  if (!/^[0-9a-f-]{36}$/i.test(requestId) || csrf.length < 32 || !['approve', 'deny'].includes(decision)) {
    return new Response('Invalid consent request.', { status: 400 });
  }
  const pending = await db.prepare('SELECT * FROM oauth_authorization_requests WHERE request_id = ? AND expires_at > ?')
    .bind(requestId, now()).first();
  if (!pending || !safeEqual(await hashSecret(csrf), pending.csrf_hash)) {
    return new Response('Authorization request expired. Please reconnect.', { status: 400 });
  }
  const consumed = await db.prepare('DELETE FROM oauth_authorization_requests WHERE request_id = ? AND csrf_hash = ? RETURNING request_id')
    .bind(requestId, pending.csrf_hash).first();
  if (!consumed) return new Response('Authorization request already used.', { status: 409 });
  if (decision === 'deny') return redirectError(pending.redirect_uri, 'access_denied', pending.state);

  const code = base64url(crypto.getRandomValues(new Uint8Array(32)));
  await db.prepare('INSERT INTO oauth_authorization_codes (code_hash,client_id,account_id,username,display_name,redirect_uri,scope,code_challenge,resource,expires_at,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)')
    .bind(await hashSecret(code), pending.client_id, String(session.id), String(session.username),
      clean(session.name || session.username, 100), pending.redirect_uri, pending.scope,
      pending.code_challenge, pending.resource, now() + CODE_TTL, now()).run();
  const destination = new URL(pending.redirect_uri);
  destination.searchParams.set('code', code);
  destination.searchParams.set('state', pending.state);
  return Response.redirect(destination.toString(), 302);
}

async function token(request, env) {
  const db = env.OAUTH_DB;
  if (!db) return oauthError('server_error', 'OAuth storage unavailable.', 503);
  if (!String(request.headers.get('content-type') || '').includes('application/x-www-form-urlencoded')) {
    return oauthError('invalid_request', 'Use form-encoded token requests.');
  }
  const tokenBody = await limitedText(request, 16384);
  if (tokenBody === null) return oauthError('invalid_request', 'Token request too large.');
  const form = new URLSearchParams(tokenBody);
  const clientId = form.get('client_id') || '';
  const resource = form.get('resource') || '';
  const grantType = form.get('grant_type') || '';
  if (!clientId || resource !== RESOURCE) return oauthError('invalid_request', 'client_id and exact resource are required.');
  const client = await db.prepare('SELECT * FROM oauth_clients WHERE client_id = ?').bind(clientId).first();
  if (!client) return oauthError('invalid_client', 'Unknown OAuth client.', 401);
  if (!jsonArray(client.grant_types_json).includes(grantType)) return oauthError('unauthorized_client', 'This client is not registered for the requested grant.');
  if (grantType === 'authorization_code') return exchangeCode(db, form, clientId, resource);
  if (grantType === 'refresh_token') return rotateRefresh(db, form, clientId, resource);
  return oauthError('unsupported_grant_type', 'Unsupported grant type.');
}

async function exchangeCode(db, form, clientId, resource) {
  const code = form.get('code') || '';
  const redirect = form.get('redirect_uri') || '';
  const verifier = form.get('code_verifier') || '';
  if (!code || !redirect || !verifier) return oauthError('invalid_request', 'code, redirect_uri and code_verifier are required.');
  const codeHash = await hashSecret(code);
  const row = await db.prepare('SELECT * FROM oauth_authorization_codes WHERE code_hash = ? AND client_id = ?').bind(codeHash, clientId).first();
  if (!row || row.expires_at <= now() || row.redirect_uri !== redirect || row.resource !== resource ||
      !(await verifyPkce(verifier, row.code_challenge))) return oauthError('invalid_grant', 'Authorization code invalid or expired.');
  const used = await db.prepare('UPDATE oauth_authorization_codes SET consumed_at = ? WHERE code_hash = ? AND consumed_at IS NULL AND expires_at > ? RETURNING *')
    .bind(now(), codeHash, now()).first();
  if (!used) return oauthError('invalid_grant', 'Authorization code already used.');
  return issueTokens(db, used, null);
}

async function rotateRefresh(db, form, clientId, resource) {
  const raw = form.get('refresh_token') || '';
  if (!raw) return oauthError('invalid_request', 'refresh_token is required.');
  const tokenHash = await hashSecret(raw);
  const row = await db.prepare('SELECT * FROM oauth_refresh_tokens WHERE token_hash = ? AND client_id = ?').bind(tokenHash, clientId).first();
  if (!row || row.resource !== resource) return oauthError('invalid_grant', 'Refresh token invalid.');
  if (row.used_at || row.revoked_at) {
    await db.prepare('UPDATE oauth_refresh_tokens SET revoked_at = ? WHERE family_id = ? AND revoked_at IS NULL').bind(now(), row.family_id).run();
    await db.prepare('UPDATE oauth_access_tokens SET revoked_at = ? WHERE family_id = ? AND revoked_at IS NULL').bind(now(), row.family_id).run();
    return oauthError('invalid_grant', 'Refresh-token reuse detected. Reconnect Redlighte.');
  }
  if (row.expires_at <= now()) return oauthError('invalid_grant', 'Refresh token expired.');
  const used = await db.prepare('UPDATE oauth_refresh_tokens SET used_at = ? WHERE token_hash = ? AND used_at IS NULL AND revoked_at IS NULL AND expires_at > ? RETURNING *')
    .bind(now(), tokenHash, now()).first();
  if (!used) return oauthError('invalid_grant', 'Refresh token already used.');
  return issueTokens(db, used, used.family_id);
}

async function issueTokens(db, grant, familyId) {
  const access = base64url(crypto.getRandomValues(new Uint8Array(32)));
  const refresh = base64url(crypto.getRandomValues(new Uint8Array(48)));
  const family = familyId || crypto.randomUUID();
  const timestamp = now();
  await db.batch([
    db.prepare('INSERT INTO oauth_access_tokens (token_hash,family_id,client_id,account_id,username,display_name,scope,resource,expires_at,created_at) VALUES (?,?,?,?,?,?,?,?,?,?)')
      .bind(await hashSecret(access), family, grant.client_id, grant.account_id, grant.username, grant.display_name, grant.scope, grant.resource, timestamp + ACCESS_TTL, timestamp),
    db.prepare('INSERT INTO oauth_refresh_tokens (token_hash,family_id,client_id,account_id,username,display_name,scope,resource,expires_at,created_at) VALUES (?,?,?,?,?,?,?,?,?,?)')
      .bind(await hashSecret(refresh), family, grant.client_id, grant.account_id, grant.username, grant.display_name, grant.scope, grant.resource, timestamp + REFRESH_TTL, timestamp)
  ]);
  return json({ access_token: access, token_type: 'Bearer', expires_in: ACCESS_TTL, refresh_token: refresh, scope: grant.scope });
}

async function revoke(request, env) {
  const db = env.OAUTH_DB;
  if (!db) return oauthError('server_error', 'OAuth storage unavailable.', 503);
  const revokeBody = await limitedText(request, 16384);
  if (revokeBody === null) return oauthError('invalid_request', 'Revocation request too large.');
  const form = new URLSearchParams(revokeBody);
  const raw = form.get('token') || '';
  if (!raw) return new Response(null, { status: 200, headers: noStore() });
  const tokenHash = await hashSecret(raw);
  const hint = form.get('token_type_hint');
  if (hint === 'refresh_token') {
    const row = await db.prepare('SELECT family_id FROM oauth_refresh_tokens WHERE token_hash = ?').bind(tokenHash).first();
    if (row) {
      await db.prepare('UPDATE oauth_refresh_tokens SET revoked_at = ? WHERE family_id = ? AND revoked_at IS NULL').bind(now(), row.family_id).run();
      await db.prepare('UPDATE oauth_access_tokens SET revoked_at = ? WHERE family_id = ? AND revoked_at IS NULL').bind(now(), row.family_id).run();
    }
  } else {
    await db.prepare('UPDATE oauth_access_tokens SET revoked_at = ? WHERE token_hash = ? AND revoked_at IS NULL').bind(now(), tokenHash).run();
  }
  return new Response(null, { status: 200, headers: noStore() });
}

async function mcpEndpoint(request, env) {
  if (request.method !== 'POST') return new Response('Use POST for MCP requests.', { status: 405, headers: { Allow: 'POST', 'Cache-Control': 'no-store' } });
  if (!String(request.headers.get('content-type') || '').toLowerCase().includes('application/json')) return new Response('MCP requests must use application/json.', { status: 415 });
  const raw = await limitedText(request, MAX_BODY);
  if (raw === null) return json({ error: 'Request body too large.' }, 413);
  let message;
  try { message = JSON.parse(raw); }
  catch { return json({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } }, 400); }

  let context = null;
  if (message?.method === 'tools/call') {
    context = await authenticate(request, env);
    if (!context) return authRequired(message?.id ?? null);
    const definition = MCP_TOOLS.find(item => item.name === message?.params?.name);
    if (!definition) return json(await handleMcpJsonRpc(message, {}));
    const required = definition._meta.securitySchemes.flatMap(item => item.scopes || []);
    if (!hasRequiredScopes(context.scopes, required)) return json({
      jsonrpc: '2.0', id: message?.id ?? null,
      error: { code: -32003, message: 'Permission not granted for this tool.' }
    }, 403, { 'WWW-Authenticate': 'Bearer error="insufficient_scope"' });
    const account = await coreAccountData(env, context);
    if (!account || String(account.user?.id) !== String(context.account_id) ||
        String(account.user?.username) !== String(context.username)) {
      await revokeAccess(env, context.tokenHash);
      return authRequired(message?.id ?? null, 'invalid_token');
    }
    context.account = account;
  }
  const result = await handleMcpJsonRpc(message, context ? toolHandlers(env, context) : {});
  if (result === null) return new Response(null, { status: 202, headers: noStore() });
  return json(result);
}

async function authenticate(request, env) {
  if (!env.OAUTH_DB) return null;
  const raw = parseBearerToken(request.headers);
  if (!raw) return null;
  const tokenHash = await hashSecret(raw);
  const row = await env.OAUTH_DB.prepare('SELECT * FROM oauth_access_tokens WHERE token_hash = ? AND resource = ? AND revoked_at IS NULL AND expires_at > ?')
    .bind(tokenHash, RESOURCE, now()).first();
  if (!row) return null;
  return { tokenHash, client_id: row.client_id, account_id: row.account_id, username: row.username,
    display_name: row.display_name, scopes: normalizeScopes(row.scope) };
}

function toolHandlers(env, context) {
  return {
    async get_profile() {
      const user = context.account.user || {};
      return { id: user.id, name: user.name, username: user.username };
    },
    async get_settings() {
      return pick(context.account.settings || {}, ['theme', 'accent', 'accentPreset', 'avatar']);
    },
    async update_settings(args) {
      const patch = {};
      if (args.theme !== undefined) {
        if (!['dark', 'light'].includes(args.theme)) throw new Error('theme must be dark or light.');
        patch.theme = args.theme;
      }
      if (args.accent !== undefined) {
        if (typeof args.accent !== 'string' || !/^#[0-9a-fA-F]{6}$/.test(args.accent)) throw new Error('accent must be a six-digit hex color.');
        patch.accent = args.accent;
      }
      if (args.accentPreset !== undefined) {
        if (typeof args.accentPreset !== 'string' || !/^[a-z0-9-]{1,40}$/i.test(args.accentPreset)) throw new Error('Invalid accent preset.');
        patch.accentPreset = args.accentPreset;
      }
      if (!Object.keys(patch).length) throw new Error('Provide at least one supported setting.');
      await coreRequest(env, context, '/api/account/data', 'PUT', { settings: patch });
      return { ok: true, settings: { ...context.account.settings, ...patch } };
    },
    async list_chats() {
      const chats = Array.isArray(context.account.chats) ? context.account.chats : [];
      return { chats: chats.slice(-50).map(chat => ({
        conversation_id: chatId(chat), title: clean(chat.title || chat.name || 'Redlighte conversation', 160),
        createdAt: chat.createdAt || null, updatedAt: chat.updatedAt || null
      })).filter(item => item.conversation_id) };
    },
    async get_chat(args) {
      const id = validChatId(args.conversation_id);
      const chats = Array.isArray(context.account.chats) ? context.account.chats : [];
      const record = chats.find(chat => chatId(chat) === id);
      if (!record) throw new Error('Conversation is not saved in this account.');
      if (!env.CONVERSATIONS) throw new Error('Conversation storage unavailable.');
      const stubId = env.CONVERSATIONS.idFromName(String(context.account_id) + ':' + id);
      const response = await env.CONVERSATIONS.get(stubId).fetch('https://conversation-context.internal/state');
      if (!response.ok) throw new Error('Conversation context unavailable.');
      const state = await response.json();
      return { conversation_id: id, title: clean(record.title || record.name || 'Redlighte conversation', 160),
        summary: String(state.summary || ''), messages: Array.isArray(state.messages) ? state.messages.slice(-24) : [] };
    },
    async redlighte_chat(args) {
      const message = typeof args.message === 'string' ? args.message.trim() : '';
      if (!message || message.length > 12000) throw new Error('Message must contain 1-12,000 characters.');
      const id = args.conversation_id ? validChatId(args.conversation_id) : crypto.randomUUID();
      const result = await coreRequest(env, context, '/api/chat', 'POST', { message, conversation_id: id });
      return { conversation_id: result.conversation_id || id, message: String(result.message || result.response || ''), model: result.model || 'Redlighte AI' };
    },
    async list_memory() {
      const snapshot = await getMemory(env, context.username);
      const memories = Array.isArray(snapshot.data?.memories) ? snapshot.data.memories : [];
      return { enabled: snapshot.data?.enabled !== false, memories: memories.filter(item => item.status === 'active').slice(0, 100).map(safeMemory) };
    },
    async add_memory(args) {
      const content = typeof args.content === 'string' ? args.content.trim() : '';
      if (!content || content.length > 500) throw new Error('Memory content must contain 1-500 characters.');
      const memory = await addManualMemory(env, context.username, {
        content, type: args.type, category: args.category, source: { manual: true, kind: 'chatgpt_mcp' }
      });
      return { ok: true, memory: safeMemory(memory) };
    },
    async delete_memory(args) {
      const id = typeof args.memory_id === 'string' ? args.memory_id.trim() : '';
      if (!id || id.length > 128) throw new Error('Valid memory_id required.');
      if (!await deleteMemory(env, context.username, id)) throw new Error('Memory entry not found.');
      return { ok: true, deleted_memory_id: id };
    }
  };
}

async function coreAccountData(env, context) {
  try { return await coreRequest(env, context, '/api/account/data'); } catch { return null; }
}

async function coreRequest(env, context, path, method = 'GET', body = null) {
  const cookie = await createMcpSessionCookie(env, {
    id: String(context.account_id), name: String(context.display_name || context.username), username: String(context.username)
  });
  const headers = new Headers({ Cookie: cookie });
  if (body !== null) headers.set('Content-Type', 'application/json');
  const req = new Request(ORIGIN + path, { method, headers, body: body === null ? undefined : JSON.stringify(body) });
  const response = await core.fetch(req, env);
  let data = null;
  try { data = await response.json(); } catch {}
  if (!response.ok) throw new Error(data?.error || 'Redlighte account service failed.');
  return data;
}

async function revokeAccess(env, tokenHash) {
  await env.OAUTH_DB.prepare('UPDATE oauth_access_tokens SET revoked_at = ? WHERE token_hash = ? AND revoked_at IS NULL')
    .bind(now(), tokenHash).run();
}

function authRequired(id, error = 'invalid_token') {
  const challenge = 'Bearer resource_metadata="' + ORIGIN + '/.well-known/oauth-protected-resource", error="' + error + '"';
  return json({ jsonrpc: '2.0', id, error: { code: -32001, message: 'Connect your Redlighte account to continue.',
    _meta: { 'mcp/www_authenticate': [challenge] } } }, 401, { 'WWW-Authenticate': challenge });
}

function consentHtml(requestId, csrf, clientName, scopes, displayName) {
  const labels = { profile: 'مشاهده پروفایل', 'settings:read': 'مشاهده تنظیمات ظاهری',
    'settings:write': 'تغییر تنظیمات ظاهری', chats: 'مشاهده و ادامه گفتگوها',
    'memory:read': 'مشاهده حافظه', 'memory:write': 'افزودن یا حذف یک مورد حافظه با درخواست شما' };
  const items = scopes.map(s => '<li>' + esc(labels[s] || s) + '</li>').join('');
  return '<!doctype html><html lang="fa" dir="rtl"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>اتصال به ردلایت</title><style>*{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:center;background:#09090b;color:#f5f5f5;font:15px/1.8 system-ui;padding:22px}.card{width:min(100%,520px);border:1px solid #ffffff20;border-radius:24px;padding:28px;background:#151518}.brand{color:#ff4054;font-weight:900}.muted{color:#a1a1aa}.scope{padding:0 22px}.scope li{margin:8px 0}.actions{display:flex;gap:10px;margin-top:24px}button{border:0;border-radius:12px;padding:12px 18px;font:inherit;font-weight:800;cursor:pointer}.approve{background:#ff3045;color:white;flex:1}.deny{background:#27272a;color:#eee}.notice{font-size:12px;color:#a1a1aa;margin-top:18px}</style><main class="card"><div class="brand">REDLIGHTE</div><h1>اتصال حساب ردلایت</h1><p><b>' + esc(displayName) + '</b>، برنامهٔ <b>' + esc(clientName) + '</b> درخواست اتصال به حساب شما را دارد.</p><p class="muted">دسترسی‌های درخواستی:</p><ul class="scope">' + items + '</ul><form method="post" action="/oauth/authorize/consent"><input type="hidden" name="request_id" value="' + esc(requestId) + '"><input type="hidden" name="csrf" value="' + esc(csrf) + '"><div class="actions"><button class="approve" name="decision" value="approve">تأیید اتصال</button><button class="deny" name="decision" value="deny">رد درخواست</button></div></form><p class="notice">هر زمان خواستید می‌توانید اتصال را لغو کنید. رمز عبور ردلایت با ChatGPT به اشتراک گذاشته نمی‌شود.</p></main></html>';
}

function allowedRedirect(value) {
  if (typeof value !== 'string' || value.length > 2048) return false;
  try {
    const u = new URL(value);
    return u.protocol === 'https:' && u.hostname === 'chatgpt.com' && !u.username && !u.password && !u.hash &&
      (u.pathname === '/connector_platform_oauth_redirect' || /^\/connector\/oauth\/[A-Za-z0-9_-]{1,128}$/.test(u.pathname));
  } catch { return false; }
}

function redirectError(uri, error, state) {
  const u = new URL(uri); u.searchParams.set('error', error); if (state) u.searchParams.set('state', state);
  return Response.redirect(u.toString(), 302);
}
function chatId(chat) {
  for (const key of ['id', 'conversation_id', 'conversationId']) {
    if (typeof chat?.[key] === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(chat[key])) return chat[key];
  }
  return null;
}
function validChatId(value) {
  const id = typeof value === 'string' ? value.trim() : '';
  if (!/^[A-Za-z0-9_-]{1,128}$/.test(id)) throw new Error('Invalid conversation_id.');
  return id;
}
function safeMemory(m) {
  return { id: String(m.id || ''), type: String(m.type || 'fact'), category: String(m.category || 'knowledge'),
    content: String(m.content || '').slice(0, 500), createdAt: m.createdAt || null, updatedAt: m.updatedAt || null };
}
function pick(source, keys) { const out = {}; for (const key of keys) if (source[key] !== undefined) out[key] = source[key]; return out; }
function jsonArray(value) { try { const x = JSON.parse(value || '[]'); return Array.isArray(x) ? x : []; } catch { return []; } }
function clean(value, max) { return String(value || '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max); }
function esc(value) { return String(value || '').replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' })[c]); }
function now() { return Math.floor(Date.now() / 1000); }
function noStore() { return { 'Cache-Control': 'no-store', Pragma: 'no-cache' }; }
function json(value, status = 200, extra = {}) { return new Response(JSON.stringify(value), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', ...noStore(), ...extra } }); }
function html(value) { return new Response(value, { status: 200, headers: { 'Content-Type': 'text/html; charset=utf-8', ...noStore(), 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer' } }); }
function oauthError(error, description, status = 400) { return json({ error, error_description: description }, status); }
async function readJsonLimited(request, max) { const text = await limitedText(request, max); if (text === null) return null; try { return JSON.parse(text); } catch { return null; } }
async function limitedText(request, max) { if (Number(request.headers.get('content-length') || 0) > max) return null; const text = await request.text(); return text.length > max ? null : text; }
