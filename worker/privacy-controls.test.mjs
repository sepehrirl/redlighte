import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import workerCore from './index-core.js';
import { createAccountDeletionPreview } from './account-deletion-preview.js';

const read = path => fs.readFileSync(new URL(path, import.meta.url), 'utf8');
const core = read('./index-core.js');
const google = read('./google-auth.js');
const authUi = read('../account/auth-ui.js');
const account = read('../account/index.html');
const privacy = read('../privacy/index.html');
const privacyFa = read('../fa/privacy/index.html');
const terms = read('../terms/index.html');
const termsFa = read('../fa/terms/index.html');
const googleLogin = read('../google-login.js');
const thirdPartyAudit = read('../THIRD_PARTY_AUDIT.md');
const deletionRunbook = read('../ACCOUNT_DELETION_RUNBOOK.md');

test('password signup requires age attestation and privacy notice acknowledgement', () => {
  assert.match(core, /body\?\.ageConfirmed!==true/);
  assert.match(core, /body\?\.privacyAcknowledged!==true/);
  assert.ok(core.includes("privacyNoticeVersion:'2026-12-17.3'"));
  assert.match(authUi, /name="ageConfirmed"/);
  assert.match(authUi, /name="privacyAcknowledged"/);
});

test('Google-created accounts cannot bypass the age and privacy signup gate', () => {
  assert.match(google, /ageConfirmed:url\.searchParams\.get\('ageConfirmed'\)==='1'/);
  assert.match(google, /privacyAcknowledged:url\.searchParams\.get\('privacyAcknowledged'\)==='1'/);
  assert.match(google, /signup_required/);
  assert.ok(google.includes("privacyNoticeVersion:'2026-12-17.3'"));
});

test('authentication does not collect device telemetry on signup, login, or session checks', () => {
  assert.doesNotMatch(core, /await logDeviceInput\(/);
});

test('account deletion request is authenticated, rate limited, and stored separately', () => {
  assert.match(core, /privacy_deletion_requests/);
  assert.match(core, /env\.MESSENGER_DB\.prepare/);
  assert.match(core, /consumeRateLimit\(env,`account-deletion:/);
  assert.ok(core.includes("route==='/api/account/deletion-request'"));
  assert.match(account, /api\/account\/deletion-request/);
  assert.match(account, /id="requestAccountDeletion"/);
});

test('privacy deletion request table has constrained statuses and an account-scoped key', () => {
  const migration = read('../migrations/messenger/0008_privacy_deletion_requests.sql');
  assert.match(migration, /account_id TEXT PRIMARY KEY/);
  assert.match(migration, /CHECK\(status IN \('pending', 'completed', 'rejected'\)\)/);
});

test('public privacy notices explain data handling, user rights, and child safeguards', () => {
  for (const page of [privacy, privacyFa]) {
    assert.match(page, /children|Children|کودک|زیر ۱۵ سال/i);
    assert.match(page, /deletion|delete|حذف/i);
    assert.match(page, /Cloudflare|GitHub/);
    assert.match(page, /retention|نگهداری/i);
  }
});

test('public Terms of Service are available in English and Persian', () => {
  for (const page of [terms, termsFa]) {
    assert.match(page, /Terms of Service|شرایط استفاده/);
    assert.match(page, /15 years|۱۵ سال/);
    assert.match(page, /AI|هوش مصنوعی/);
    assert.match(page, /Privacy Notice|سیاست حریم خصوصی/);
    assert.match(page, /applicable law|قانون/);
  }
});

test('password and Google signup require and record Terms acceptance', () => {
  assert.match(authUi, /name="termsAccepted"/);
  assert.match(authUi, /termsUrl/);
  assert.match(authUi, /termsAccepted:f\.get\('termsAccepted'\)==='yes'/);
  assert.match(core, /body\?\.termsAccepted!==true/);
  assert.match(core, /termsVersion:'2026-12-17'/);
  assert.match(googleLogin, /name="termsAccepted"/);
  assert.match(googleLogin, /params\.set\('termsAccepted','1'\)/);
  assert.match(google, /termsAccepted:url\.searchParams\.get\('termsAccepted'\)==='1'/);
  assert.match(google, /url\.searchParams\.get\('ageConfirmed'\)!=='1'/);
  assert.match(google, /url\.searchParams\.get\('privacyAcknowledged'\)!=='1'/);
  assert.match(google, /url\.searchParams\.get\('termsAccepted'\)!=='1'/);
  assert.match(google, /statePayload\.termsAccepted!==true/);
  assert.match(google, /body\?\.termsAccepted!==true/);
  assert.match(google, /termsVersion:'2026-12-17'/);
});


test('privacy notices disclose identified third-party providers and the main data flows', () => {
  for (const page of [privacy, privacyFa]) {
    assert.match(page, /Cloudflare Workers AI/);
    assert.match(page, /Google Fonts/);
    assert.match(page, /GitHub/);
    assert.match(page, /YouTube/);
    assert.match(page, /The Verge|ناشران منابع خبری/);
    assert.match(page, /STUN/);
  }
});

test('public Cookie Policies disclose external browser resources and embedded media in both languages', () => {
  const cookies = read('../cookies/index.html');
  const cookiesFa = read('../fa/cookies/index.html');
  for (const page of [cookies, cookiesFa]) {
    assert.match(page, /Google Fonts/);
    assert.match(page, /YouTube/);
    assert.match(page, /STUN/);
    assert.match(page, /external|خارجی/i);
  }
});

test('public Cookie Policies describe essential cookies and browser storage in both languages', () => {
  const cookies = read('../cookies/index.html');
  const cookiesFa = read('../fa/cookies/index.html');
  for (const page of [cookies, cookiesFa]) {
    assert.match(page, /redlighte_session/);
    assert.match(page, /redlighte_google_state/);
    assert.match(page, /localStorage/);
    assert.match(page, /analytics|تحلیلی/i);
    assert.match(page, /Privacy Notice|سیاست حریم خصوصی/);
  }
  assert.match(privacy, /href="\/cookies\//);
  assert.match(privacyFa, /href="\/fa\/cookies\//);
});


test('manual login requires all three legal confirmations before issuing a session', () => {
  const login = core.slice(core.indexOf('async function login('));
  assert.match(login, /body\?\.ageConfirmed!==true/);
  assert.match(login, /body\?\.privacyAcknowledged!==true/);
  assert.match(login, /body\?\.termsAccepted!==true/);
  assert.match(login, /AGE_CONFIRMATION_REQUIRED/);
  assert.match(login, /PRIVACY_ACKNOWLEDGEMENT_REQUIRED/);
  assert.match(login, /TERMS_ACCEPTANCE_REQUIRED/);
});

test('login and signup forms always render all three required confirmations', () => {
  for (const field of ['ageConfirmed', 'privacyAcknowledged', 'termsAccepted']) {
    assert.match(authUi, new RegExp('name="' + field + '"[^>]*required'));
  }
  assert.match(authUi, /ageConfirmed:f\.get\('ageConfirmed'\)==='yes'/);
  assert.match(authUi, /privacyAcknowledged:f\.get\('privacyAcknowledged'\)==='yes'/);
  assert.match(authUi, /termsAccepted:f\.get\('termsAccepted'\)==='yes'/);
  assert.match(authUi, /ageConfirmed:f\.get\('ageConfirmed'\)==='yes',privacyAcknowledged:f\.get\('privacyAcknowledged'\)==='yes',termsAccepted:f\.get\('termsAccepted'\)==='yes'/);
});

test('Google login requires all three confirmations for new and already-linked accounts', () => {
  assert.match(googleLogin, /if\(!age\.checked\)/);
  assert.match(googleLogin, /if\(!privacy\.checked\)/);
  assert.match(googleLogin, /if\(!terms\.checked\)/);
  assert.match(google, /ageConfirmed:url\.searchParams\.get\('ageConfirmed'\)==='1'/);
  assert.match(google, /privacyAcknowledged:url\.searchParams\.get\('privacyAcknowledged'\)==='1'/);
  assert.match(google, /termsAccepted:url\.searchParams\.get\('termsAccepted'\)==='1'/);
  const callback = google.slice(google.indexOf('async function googleCallback'));
  assert.ok(callback.indexOf('statePayload.ageConfirmed!==true') < callback.indexOf('if(mapping)'));
  assert.ok(callback.indexOf('statePayload.privacyAcknowledged!==true') < callback.indexOf('if(mapping)'));
  assert.ok(callback.indexOf('statePayload.termsAccepted!==true') < callback.indexOf('if(mapping)'));
});

test('runtime password login rejects each missing legal confirmation before issuing a session', async () => {
  const confirmations = ['ageConfirmed', 'privacyAcknowledged', 'termsAccepted'];

  for (const missing of confirmations) {
    const body = {
      username: 'runtime-consent-test',
      password: 'not-a-real-password',
      ageConfirmed: true,
      privacyAcknowledged: true,
      termsAccepted: true,
    };
    body[missing] = false;

    const request = new Request('https://redlighte.ir/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Origin': 'https://redlighte.ir' },
      body: JSON.stringify(body),
    });
    const response = await workerCore.fetch(request, {});
    const payload = await response.json();

    assert.equal(response.status, 400, missing);
    assert.equal(payload.error, {
      ageConfirmed: 'AGE_CONFIRMATION_REQUIRED',
      privacyAcknowledged: 'PRIVACY_ACKNOWLEDGEMENT_REQUIRED',
      termsAccepted: 'TERMS_ACCEPTANCE_REQUIRED',
    }[missing], missing);
    assert.equal(response.headers.get('Set-Cookie'), null, missing);
  }
});


test('runtime Google callback rejects each missing legal confirmation before issuing a session', async () => {
  const confirmations = ['ageConfirmed', 'privacyAcknowledged', 'termsAccepted'];
  const secret = 'runtime-google-callback-test-secret';

  async function signedStateCookie(payload) {
    const raw = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64');
    const key = await crypto.subtle.importKey(
      'raw',
      new TextEncoder().encode(secret),
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['sign'],
    );
    const signature = new Uint8Array(await crypto.subtle.sign(
      'HMAC',
      key,
      new TextEncoder().encode(raw),
    ));
    const hex = [...signature].map(byte => byte.toString(16).padStart(2, '0')).join('');
    return raw + '.' + hex;
  }

  for (const missing of confirmations) {
    const state = {
      state: 'runtime-google-state',
      nonce: 'runtime-google-nonce',
      codeVerifier: 'runtime-google-code-verifier',
      returnTo: '/',
      ageConfirmed: true,
      privacyAcknowledged: true,
      termsAccepted: true,
      exp: Date.now() + 60_000,
    };
    state[missing] = false;

    const cookie = await signedStateCookie(state);
    const request = new Request(
      'https://redlighte.ir/api/auth/google/callback?code=runtime-code&state=runtime-google-state',
      {
        headers: {
          Cookie: 'redlighte_google_state=' + cookie,
        },
      },
    );

    const response = await (await import('./google-auth.js')).default.fetch(request, {
      AUTH_SECRET: secret,
    });
    const location = response.headers.get('Location') || '';
    const setCookie = response.headers.get('Set-Cookie') || '';

    assert.equal(response.status, 302, missing);
    assert.match(location, /google_error=consent_required/, missing);
    assert.match(setCookie, /redlighte_google_state=;/, missing);
    assert.match(setCookie, /redlighte_google_pending=;/, missing);
    assert.doesNotMatch(setCookie, /redlighte_session=/, missing);
  }
});

test('third-party privacy disclosures cover the active Room browser integrations', () => {
  const roomClient = read('../room/app.js');
  const privacyEn = read('../privacy/index.html');
  const privacyFa = read('../fa/privacy/index.html');
  const cookiesEn = read('../cookies/index.html');
  const cookiesFa = read('../fa/cookies/index.html');
  const fonts = read('../ecosystem-font.css');
  const faApp = read('../fa/app/index.html');

  assert.ok(fonts.includes('fonts.googleapis.com'));
  assert.ok(roomClient.includes('stun:stun.l.google.com'));
  assert.ok(roomClient.includes('stun:stun.cloudflare.com'));
  assert.ok(roomClient.includes('youtube.com/embed'));
  for (const page of [privacyEn, privacyFa, cookiesEn, cookiesFa]) {
    assert.match(page, /Google Fonts/);
    assert.match(page, /YouTube/);
    assert.match(page, /STUN/);
  }
  assert.match(privacyEn, /Cloudflare.{0,80}STUN|STUN.{0,80}Cloudflare/i);
  assert.match(privacyFa, /Cloudflare.{0,80}STUN|STUN.{0,80}Cloudflare/i);
  assert.equal(faApp.includes('cdn.jsdelivr.net'), false);
});


test('source-level third-party audit documents identified providers and its verification boundary', () => {
  for (const provider of ['Cloudflare Workers AI', 'GitHub API', 'Google OAuth', 'Google Fonts', 'Google STUN', 'Cloudflare STUN', 'YouTube', 'News publishers']) {
    assert.ok(thirdPartyAudit.includes(provider), 'Missing provider: ' + provider);
  }
  assert.match(thirdPartyAudit, /not a packet capture/i);
  assert.match(thirdPartyAudit, /No Redlighte analytics or advertising SDK\/cookie was identified/);
});

test('account deletion runbook inventories active stores and states current limitations', () => {
  for (const store of ['redlighte-data', 'MESSENGER_DB', 'ARTICLES_DB', 'OAUTH_DB', 'CONVERSATIONS', 'IMAGE_STORAGE', 'ROOMS', 'PRESENCE', 'LIVE_SHARE']) {
    assert.ok(deletionRunbook.includes(store), 'Missing deletion store: ' + store);
  }
  assert.match(deletionRunbook, /automatic end-to-end deletion is not implemented/i);
  assert.match(deletionRunbook, /Git history/);
  assert.match(deletionRunbook, /keep the request pending/i);
});


test('account deletion preview is a non-destructive inventory and blocks execution while stores are unverified', () => {
  const preview = createAccountDeletionPreview({
    username: 'preview-user',
    userFiles: ['data.json', 'memory.json', 'pulse.json'],
    googleMappingFound: true,
    messenger: { users: 1, messages: 4, conversation_members: 2 },
    articles: { article_likes: 3, article_comments: 1 },
    oauth: { oauth_access_tokens: 2, oauth_refresh_tokens: 1 },
    durableObjects: { status: 'not_enumerated' },
  });

  assert.equal(preview.mode, 'dry-run');
  assert.equal(preview.canExecute, false);
  assert.equal(preview.account.username, 'preview-user');
  assert.equal(preview.stores.githubData.fileCount, 3);
  assert.equal(preview.stores.messengerD1.records.messages, 4);
  assert.equal(preview.stores.articlesD1.records.article_likes, 3);
  assert.equal(preview.stores.oauthD1.records.oauth_access_tokens, 2);
  assert.equal(preview.stores.durableObjects.status, 'not_enumerated');
  assert.ok(preview.blockers.length > 0);
  assert.equal(JSON.stringify(preview).includes('passwordHash'), false);
});


test('account deletion preview marks incomplete inventories and never enables deletion', () => {
  const preview = createAccountDeletionPreview({
    username: 'incomplete-user',
    userFiles: null,
    googleMappingFound: null,
    messenger: { users: null, messages: 0 },
    articles: { article_likes: 0 },
    oauth: { accessTokens: null },
  });

  assert.equal(preview.canExecute, false);
  assert.equal(preview.stores.githubData.status, 'incomplete');
  assert.equal(preview.stores.messengerD1.status, 'incomplete');
  assert.equal(preview.stores.oauthD1.status, 'incomplete');
  assert.ok(preview.blockers.some(item => item.includes('Google account mapping')));
  assert.ok(preview.blockers.some(item => item.includes('Messenger D1')));
});

test('account deletion preview endpoint is exposed only through authenticated account routing', () => {
  assert.ok(core.includes("url.pathname==='/api/account/deletion-preview'"));
  assert.ok(core.includes("route==='/api/account/deletion-preview'"));
  assert.match(core, /if\(!session\)return json\(\{error:'Unauthorized\.'\},401,cors\)/);
  assert.match(core, /if\(request\.method!=='GET'\)return json\(\{error:'Method not allowed\.'\},405/);
  assert.match(core, /'Cache-Control':'no-store'/);
});


test('account deletion preview treats nested GitHub data as incomplete', () => {
  const preview = createAccountDeletionPreview({
    username: 'nested-user',
    userFiles: ['data.json'],
    userDirectoryHasSubdirectories: true,
    googleMappingFound: false,
    messenger: { users: 0 },
    articles: { likes: 0 },
    oauth: { accessTokens: 0 },
  });

  assert.equal(preview.canExecute, false);
  assert.equal(preview.stores.githubData.status, 'incomplete');
  assert.equal(preview.stores.githubData.fileCount, 1);
  assert.ok(preview.blockers.some(item => item.includes('Nested GitHub')));
});


test('account deletion Durable Object audit is backed by every active namespace and ownership strategy', () => {
  const config = JSON.parse(read('../wrangler.jsonc'));
  const audit = read('../ACCOUNT_DELETION_DURABLE_OBJECT_AUDIT.md');
  const room = read('./room.js');
  const liveShare = read('./live-share.js');
  const conversation = read('./conversation-context.js');
  const imageStorage = read('./image-storage.js');
  const coreSource = read('./index-core.js');
  const messengerSource = read('./messenger.js');

  const expected = {
    ROOMS: 'RoomDurableObject',
    PRESENCE: 'PresenceDurableObject',
    ROOM_INDEX: 'RoomIndexDurableObject',
    LIVE_SHARE: 'LiveShareDurableObject',
    CONVERSATIONS: 'ConversationContextDurableObject',
    IMAGE_STORAGE: 'ImageStorageDurableObject',
  };
  for (const [binding, className] of Object.entries(expected)) {
    assert.ok(config.durable_objects.bindings.some(item => item.name === binding && item.class_name === className));
    assert.ok(audit.includes(binding), 'Audit missing binding ' + binding);
    assert.ok(audit.includes(className), 'Audit missing class ' + className);
  }

  assert.match(room, /PRESENCE\.get\(env\.PRESENCE\.idFromName\(auth\.user\.username\)\)/);
  assert.match(room, /ROOM_INDEX\.idFromName\('global'\)/);
  assert.match(room, /ROOMS\.idFromName\(id\)/);
  assert.match(liveShare, /LIVE_SHARE\.idFromName\(roomId\)/);
  assert.match(coreSource, /idFromName\(\x60\$\{String\(accountId\)\}:\$\{conversationId\}\x60\)/);
  assert.match(messengerSource, /idFromName\('messenger:'\+id\)/);
  assert.match(imageStorage, /IMAGE_STORAGE\.idFromName\(key\)/);
  assert.match(audit, /shared room/i);
  assert.match(audit, /global singleton/i);
  assert.match(audit, /No live namespace enumeration/i);
  assert.match(audit, /canExecute remains false/i);
});


test('account deletion candidate manifest lists only validated identifiers and preserves shared scopes', async () => {
  const { createAccountDeletionManifest } = await import('./account-deletion-manifest.js');
  const manifest = createAccountDeletionManifest({
    accountId: 'account-123',
    username: 'test-user',
    savedChats: [
      { id: 'chat_1', title: 'Private title must not be copied' },
      { conversation_id: 'chat-2' },
      { id: 'bad/id' },
      { id: 'chat_1' },
    ],
    messengerConversations: [
      { id: 'messenger-1', type: 'group', memberCount: 3 },
      { id: 'messenger-2', type: 'direct', memberCount: 2 },
      { id: 'messenger-1', type: 'group', memberCount: 3 },
    ],
    imageObjects: [
      { id: 'image-1', object_key: 'opaque-image-key-1' },
      { id: 'image-2', object_key: '' },
    ],
    ownedRooms: [{ id: 'room-1' }, { id: 'room-1' }],
    presenceInvitations: [{ id: 'invite-1', roomId: 'room-2', status: 'pending' }],
  });

  assert.equal(manifest.mode, 'candidate-only');
  assert.equal(manifest.canExecute, false);
  assert.equal(manifest.account.id, 'account-123');
  assert.equal(manifest.summary.aiConversations, 2);
  assert.equal(manifest.summary.messengerConversations, 2);
  assert.equal(manifest.summary.imageObjects, 1);
  assert.equal(manifest.summary.ownedRooms, 1);
  assert.equal(manifest.summary.invitations, 1);
  assert.equal(manifest.candidates.aiConversations[0].scope, 'account-exclusive');
  assert.equal(manifest.candidates.messengerConversations[0].scope, 'shared');
  assert.equal(manifest.candidates.messengerConversations[0].memberCount, 3);
  assert.equal(manifest.candidates.aiConversations[0].objectName, 'account-123:chat_1');
  assert.equal(manifest.candidates.messengerConversations[0].objectName, 'messenger:messenger-1');
  assert.equal(manifest.candidates.imageObjects[0].objectKey, 'opaque-image-key-1');
  assert.doesNotMatch(JSON.stringify(manifest), /Private title must not be copied/);
  assert.equal(JSON.stringify(manifest).includes('bad/id'), false);
  assert.ok(manifest.blockers.some(item => /room membership/i.test(item)));
  assert.ok(manifest.blockers.some(item => /inviter-side/i.test(item)));
});

test('deletion preview exposes a read-only candidate manifest without content payloads', () => {
  assert.match(core, /createAccountDeletionManifest/);
  assert.match(core, /image_generation_usage WHERE user_id=\? AND status='completed'/);
  assert.match(core, /conversation_members cm JOIN conversations c/);
  assert.match(core, /room-index\/mine/);
  assert.match(core, /presence\/deletion-inventory/);
  assert.match(read('./room.js'), /deletion-inventory/);
  assert.match(core, /candidateManifest=manifest/);
  assert.match(core, /Cache-Control/);
});


test('account deletion manifest separates owned and non-owner room memberships and sent invitations', async () => {
  const { createAccountDeletionManifest } = await import('./account-deletion-manifest.js');
  const manifest = createAccountDeletionManifest({
    accountId: 'account-123',
    username: 'test-user',
    ownedRooms: [{ id: 'room-owner' }],
    memberRooms: [
      { id: 'room-member', role: 'member', memberCount: 4 },
      { id: 'room-owner', role: 'owner', memberCount: 1 },
      { id: 'room-member', role: 'member', memberCount: 4 },
    ],
    presenceInvitations: [
      { id: 'invite-sent', roomId: 'room-1', status: 'accepted', direction: 'sent', counterpartUsername: 'target-user' },
      { id: 'invite-received', roomId: 'room-2', status: 'pending', direction: 'received', counterpartUsername: 'sender-user' },
    ],
  });

  assert.equal(manifest.summary.memberRooms, 1);
  assert.equal(manifest.summary.sentInvitations, 1);
  assert.equal(manifest.summary.receivedInvitations, 1);
  assert.equal(manifest.candidates.memberRooms[0].id, 'room-member');
  assert.equal(manifest.candidates.memberRooms[0].scope, 'shared');
  assert.equal(manifest.candidates.memberRooms[0].role, 'member');
  assert.equal(manifest.candidates.invitations.find(item => item.id === 'invite-sent').direction, 'sent');
  assert.equal(manifest.candidates.invitations.find(item => item.id === 'invite-sent').counterpartUsername, 'target-user');
  assert.equal(manifest.candidates.invitations.find(item => item.id === 'invite-received').counterpartUsername, 'sender-user');
  assert.equal(manifest.canExecute, false);
});

test('Room and Presence inventory routes expose membership and inviter-side metadata without shared content', () => {
  const room = read('./room.js');
  const coreSource = read('./index-core.js');
  assert.match(coreSource, /room-index\/deletion-inventory/);
  assert.match(coreSource, /room\/deletion-membership/);
  assert.match(room, /u\.pathname===\x27\/deletion-membership\x27/);
  assert.match(room, /presence\/invite-sent/);
  assert.match(room, /presence\/invitation-status/);
  assert.match(room, /direction:'sent'/);
  assert.match(room, /direction:'received'/);
  assert.match(room, /deletion-inventory/);
  assert.match(room, /memberCount/);
  assert.doesNotMatch(room, /deleteAll\(/);
});


test('account deletion manifest tracks validated historical usernames and blocks incomplete legacy history', async () => {
  const { createAccountDeletionManifest } = await import('./account-deletion-manifest.js');
  const complete = createAccountDeletionManifest({
    accountId: 'account-123',
    username: 'new-user',
    usernameAliases: ['old-user', 'new-user', 'old-user'],
    usernameHistoryComplete: true,
  });
  assert.deepEqual(complete.account.usernameAliases, ['old-user', 'new-user']);
  assert.deepEqual(complete.candidates.presenceObjects.map(item => item.name), ['old-user', 'new-user']);
  assert.equal(complete.candidates.presenceObjects.length, 2);
  assert.equal(complete.blockers.some(item => /historical usernames/i.test(item)), false);
  assert.equal(complete.canExecute, false);

  const legacy = createAccountDeletionManifest({
    accountId: 'account-456',
    username: 'current-user',
    usernameAliases: ['current-user'],
    usernameHistoryComplete: false,
  });
  assert.ok(legacy.blockers.some(item => /historical usernames/i.test(item)));
  assert.equal(legacy.canExecute, false);
});

test('signup and username-change flows preserve an explicit username history for future deletion audits', () => {
  const coreSource = read('./index-core.js');
  const googleSource = read('./google-auth.js');
  assert.match(coreSource, /usernameHistory:\[username\]/);
  assert.match(googleSource, /usernameHistory:\[username\]/);
  assert.match(coreSource, /usernameHistoryComplete/);
  assert.match(coreSource, /previousHistory,old,next/);
  assert.match(coreSource, /storedAliases\.every\(validUsername\)&&storedAliases\.includes\(session\.username\)/);
});

test('deletion preview scans Room and Presence indexes for every recorded username alias', () => {
  const coreSource = read('./index-core.js');
  const roomSource = read('./room.js');
  assert.match(coreSource, /usernameAliases/);
  assert.match(coreSource, /usernameHistoryComplete/);
  assert.match(coreSource, /usernames:scannedUsernameAliases/);
  assert.match(coreSource, /idFromName\(alias\)/);
  assert.match(roomSource, /Array\.isArray\(b\.usernames\)/);
  assert.match(roomSource, /usernames\.has/);
});


test('account deletion manifest caps username aliases and blocks truncated history', async () => {
  const { createAccountDeletionManifest } = await import('./account-deletion-manifest.js');
  const aliases = Array.from({ length: 21 }, (_, index) => `user-${String(index).padStart(2, '0')}`);
  const manifest = createAccountDeletionManifest({
    accountId: 'account-789',
    username: 'user-20',
    usernameAliases: aliases,
    usernameHistoryComplete: true,
  });
  assert.equal(manifest.candidates.presenceObjects.length, 20);
  assert.equal(manifest.account.usernameHistoryComplete, false);
  assert.ok(manifest.blockers.some(item => /historical usernames/i.test(item)));
  assert.equal(manifest.canExecute, false);

  const invalid = createAccountDeletionManifest({
    accountId: 'account-invalid',
    username: 'current-user',
    usernameAliases: ['old-user', 'current-user', 'invalid/name'],
    usernameHistoryComplete: true,
  });
  assert.equal(invalid.account.usernameHistoryComplete, false);
  assert.ok(invalid.blockers.some(item => /historical usernames/i.test(item)));

  const unavailable = createAccountDeletionManifest({
    accountId: 'account-unavailable', username: 'current-user',
    usernameAliases: ['current-user'], usernameHistoryComplete: true,
    presenceInvitations: null,
  });
  assert.equal(unavailable.candidates.presenceObjects[0].status, 'unavailable');
});
