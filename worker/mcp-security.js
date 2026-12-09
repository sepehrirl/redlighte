const encoder = new TextEncoder();
const ALLOWED_SCOPES = new Set([
  'profile',
  'settings:read',
  'settings:write',
  'chats:read',
  'chats:write',
  'memory:read',
  'memory:write'
]);

export function base64url(bytes) {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replaceAll('=', '').replaceAll('+', '-').replaceAll('/', '_');
}

export function normalizeScopes(input) {
  const values = Array.isArray(input)
    ? input.flatMap(value => typeof value === 'string' ? value.trim().split(' ') : [])
    : typeof input === 'string' ? input.trim().split(' ') : [];
  return [...new Set(values.filter(scope => ALLOWED_SCOPES.has(scope)))].sort();
}

export function hasRequiredScopes(granted, required) {
  const grantedSet = new Set(granted);
  return required.every(scope => grantedSet.has(scope));
}

export async function createPkceChallenge(verifier) {
  if (typeof verifier !== 'string' || verifier.length < 43 || verifier.length > 128 ||
      !/^[A-Za-z0-9._~-]+$/.test(verifier)) {
    throw new TypeError('PKCE verifier must be 43-128 URL-safe characters.');
  }
  const digest = await crypto.subtle.digest('SHA-256', encoder.encode(verifier));
  return base64url(new Uint8Array(digest));
}

export async function verifyPkce(verifier, challenge) {
  if (typeof challenge !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(challenge)) return false;
  try {
    return safeEqual(await createPkceChallenge(verifier), challenge);
  } catch {
    return false;
  }
}

export async function hashSecret(secret) {
  if (typeof secret !== 'string' || secret.length < 1) {
    throw new TypeError('Secret must be a non-empty string.');
  }
  const digest = await crypto.subtle.digest('SHA-256', encoder.encode(secret));
  return base64url(new Uint8Array(digest));
}

export function safeEqual(left, right) {
  if (typeof left !== 'string' || typeof right !== 'string') return false;
  const length = Math.max(left.length, right.length);
  let difference = left.length ^ right.length;
  for (let index = 0; index < length; index += 1) {
    difference |= (left.charCodeAt(index) || 0) ^ (right.charCodeAt(index) || 0);
  }
  return difference === 0;
}

export function parseBearerToken(headers) {
  const value = headers instanceof Headers
    ? headers.get('Authorization')
    : headers?.Authorization ?? headers?.authorization;
  if (typeof value !== 'string') return null;
  const match = /^Bearer ([A-Za-z0-9._~-]{20,512})$/.exec(value);
  return match ? match[1] : null;
}

export const MCP_ALLOWED_SCOPES = Object.freeze([...ALLOWED_SCOPES]);
