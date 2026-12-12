export async function consumeRateLimit(env, key, limit, windowMs, now = Date.now()) {
  const db = env?.MESSENGER_DB;
  if (!db) throw new Error('Persistent rate-limit storage is not configured.');
  const cutoff = now - windowMs;
  const bucketKey = await hashKey(String(key));
  const row = await db.prepare(`
    INSERT INTO api_rate_limits (bucket_key, window_started_at, request_count, updated_at)
    VALUES (?, ?, 1, ?)
    ON CONFLICT(bucket_key) DO UPDATE SET
      request_count = CASE
        WHEN api_rate_limits.window_started_at <= ? THEN 1
        ELSE api_rate_limits.request_count + 1
      END,
      window_started_at = CASE
        WHEN api_rate_limits.window_started_at <= ? THEN excluded.window_started_at
        ELSE api_rate_limits.window_started_at
      END,
      updated_at = excluded.updated_at
    RETURNING request_count, window_started_at
  `).bind(bucketKey, now, now, cutoff, cutoff).first();
  if (now % 60_000 < 1_000) {
    await db.prepare('DELETE FROM api_rate_limits WHERE updated_at < ?')
      .bind(now - 86_400_000).run();
  }
  const count = Number(row?.request_count) || 0;
  return { allowed: count > 0 && count <= limit, count, remaining: Math.max(0, limit - count), resetAt: Number(row?.window_started_at || now) + windowMs };
}

export async function getSessionVersion(env, userId) {
  const db = env?.MESSENGER_DB;
  if (!db) throw new Error('Persistent session storage is not configured.');
  const row = await db.prepare('SELECT version FROM auth_session_versions WHERE user_id = ?')
    .bind(String(userId)).first();
  return Math.max(0, Number(row?.version) || 0);
}

export async function bumpSessionVersion(env, userId, now = Date.now()) {
  const db = env?.MESSENGER_DB;
  if (!db) throw new Error('Persistent session storage is not configured.');
  const row = await db.prepare(`
    INSERT INTO auth_session_versions (user_id, version, updated_at)
    VALUES (?, 1, ?)
    ON CONFLICT(user_id) DO UPDATE SET
      version = auth_session_versions.version + 1,
      updated_at = excluded.updated_at
    RETURNING version
  `).bind(String(userId), now).first();
  return Math.max(1, Number(row?.version) || 1);
}

async function hashKey(value) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return [...new Uint8Array(digest)].map(byte => byte.toString(16).padStart(2, '0')).join('');
}
