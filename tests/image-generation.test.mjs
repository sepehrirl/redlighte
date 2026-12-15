import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  isImageIntentCandidate,
  parseImageIntentResult,
  reserveImageQuota,
  refundImageReservation,
  completeImageReservation
} from '../worker/image-generation.js';

test('recognizes Persian and English visual-generation candidates', () => {
  assert.equal(isImageIntentCandidate('یه تصویر از شهر آینده بساز'), true);
  assert.equal(isImageIntentCandidate('Please draw a red bicycle'), true);
  assert.equal(isImageIntentCandidate('طراحی یه لوگو برای ردلایت'), true);
  assert.equal(isImageIntentCandidate('Explain how image models work'), true);
});

test('does not classify ordinary messages as image candidates', () => {
  assert.equal(isImageIntentCandidate('سلام، حالت چطوره؟'), false);
  assert.equal(isImageIntentCandidate('What is the capital of Italy?'), false);
});

test('accepts only a valid generate-image classifier response', () => {
  assert.deepEqual(parseImageIntentResult('{"intent":"generate_image","prompt":"A red bicycle"}'), { prompt: 'A red bicycle' });
  assert.equal(parseImageIntentResult('{"intent":"chat"}'), null);
  assert.equal(parseImageIntentResult('not json'), null);
  assert.deepEqual(parseImageIntentResult('{\"intent\":\"blocked\"}'), { blocked: true });
});

function fakeDb() {
  const records = new Map();
  return {
    records,
    prepare(sql) {
      let values = [];
      const statement = {
        bind(...args) { values = args; return statement; },
        async first() {
          if (sql.includes('INSERT INTO image_generation_usage')) {
            const [id, userId, createdAt, , cutoff, limit] = values;
            const used = [...records.values()].filter(row =>
              row.userId === userId && row.createdAt > cutoff && ['reserved', 'completed'].includes(row.status)
            ).length;
            if (used >= limit) return null;
            records.set(id, { id, userId, createdAt, status: 'reserved', objectKey: null });
            return { id };
          }
          if (sql.includes('SELECT COUNT(*) AS used')) {
            const [userId, cutoff] = values;
            const used = [...records.values()].filter(row =>
              row.userId === userId && row.createdAt > cutoff && ['reserved', 'completed'].includes(row.status)
            ).length;
            return { used };
          }
          throw new Error('Unexpected SQL: ' + sql);
        },
        async run() {
          if (sql.includes("SET status = 'refunded'")) {
            const [id, userId] = values;
            const row = records.get(id);
            if (row?.userId === userId && row.status === 'reserved') row.status = 'refunded';
            return { meta: { changes: row?.status === 'refunded' ? 1 : 0 } };
          }
          if (sql.includes("SET status = 'completed'")) {
            const [objectKey, completedAt, id, userId] = values;
            const row = records.get(id);
            if (row?.userId === userId && row.status === 'reserved') {
              row.status = 'completed';
              row.objectKey = objectKey;
              row.completedAt = completedAt;
              return { meta: { changes: 1 } };
            }
            return { meta: { changes: 0 } };
          }
          throw new Error('Unexpected SQL: ' + sql);
        }
      };
      return statement;
    }
  };
}

test('reserves no more than five concurrent image slots per account in 24 hours', async () => {
  const env = { MESSENGER_DB: fakeDb() };
  const reservations = [];
  for (let index = 0; index < 5; index++) {
    reservations.push(await reserveImageQuota(env, 'account-a', 1_000_000 + index));
  }
  const sixth = await reserveImageQuota(env, 'account-a', 1_000_010);
  assert.equal(reservations.every(item => item.allowed), true);
  assert.equal(sixth.allowed, false);
  assert.equal(sixth.quota.remaining, 0);
});

test('refund releases a failed generation slot; completion keeps it consumed', async () => {
  const env = { MESSENGER_DB: fakeDb() };
  const failed = await reserveImageQuota(env, 'account-a', 2_000_000);
  assert.equal(await refundImageReservation(env, 'account-a', failed.id), true);
  const next = await reserveImageQuota(env, 'account-a', 2_000_001);
  assert.equal(next.allowed, true);
  assert.equal(await completeImageReservation(env, 'account-a', next.id, 'account-a/image.png', 2_000_002), true);
  const quota = await reserveImageQuota(env, 'account-a', 2_000_003);
  assert.equal(quota.allowed, true);
  assert.equal(quota.quota.used, 2);
});

test('image quota is isolated by immutable account id', async () => {
  const env = { MESSENGER_DB: fakeDb() };
  for (let index = 0; index < 5; index++) await reserveImageQuota(env, 'account-a', 3_000_000 + index);
  const other = await reserveImageQuota(env, 'account-b', 3_000_010);
  assert.equal(other.allowed, true);
  assert.equal(other.quota.remaining, 4);
});

test('generated image responses are not cached across account sessions', () => {
  const core = readFileSync(new URL('../worker/index-core.js', import.meta.url), 'utf8');
  assert.match(core, /headers\.set\('Cache-Control','private, no-store'\)/);
});

test('image generation storage is bound to the Worker and has an ownership-aware D1 ledger', () => {
  const config = JSON.parse(readFileSync(new URL('../wrangler.jsonc', import.meta.url), 'utf8'));
  const sql = readFileSync(new URL('../migrations/messenger/0007_image_generation.sql', import.meta.url), 'utf8');
  assert.ok(config.durable_objects?.bindings?.some(binding => binding.name === 'IMAGE_STORAGE' && binding.class_name === 'ImageStorageDurableObject'));
  assert.ok(config.migrations?.some(migration => migration.tag === 'v7-image-storage' && migration.new_sqlite_classes?.includes('ImageStorageDurableObject')));
  assert.equal(config.r2_buckets, undefined);
  assert.match(sql, /CREATE TABLE IF NOT EXISTS image_generation_usage/);
  assert.match(sql, /user_id TEXT NOT NULL/);
  assert.match(sql, /status IN \('reserved', 'completed', 'refunded'\)/);
});


test('recognizes explicit Persian and English image-generation commands', async () => {
  const { hasExplicitImageGenerationIntent } = await import('../worker/image-generation.js');
  assert.equal(hasExplicitImageGenerationIntent('یه تصویر از شهر آینده بساز'), true);
  assert.equal(hasExplicitImageGenerationIntent('برام یه عکس از گربه بکش'), true);
  assert.equal(hasExplicitImageGenerationIntent('Create an image of a red bicycle'), true);
  assert.equal(hasExplicitImageGenerationIntent('Render an image of a cinematic mountain landscape'), true);
});

test('does not mistake image discussion for an image-generation command', async () => {
  const { hasExplicitImageGenerationIntent } = await import('../worker/image-generation.js');
  assert.equal(hasExplicitImageGenerationIntent('تصویرسازی با هوش مصنوعی چطور کار می‌کند؟'), false);
  assert.equal(hasExplicitImageGenerationIntent('این تصویر را توصیف کن'), false);
});

test('routes explicit image requests even when the text classifier incorrectly says chat', async () => {
  const { detectImageRequest } = await import('../worker/image-generation.js');
  const message = 'یه تصویر از شهر آینده بساز';
  const env = { AI: { run: async () => ({ response: '{"intent":"chat"}' }) } };
  assert.deepEqual(await detectImageRequest(env, message), { prompt: message });
});


test('main chat exposes an animated image-generation state and a download control', () => {
  const app = readFileSync(new URL('../app.js', import.meta.url), 'utf8');
  const styles = readFileSync(new URL('../image-generation.css', import.meta.url), 'utf8');
  assert.match(app, /showImageGenerationPending/);
  assert.match(app, /download/);
  assert.match(styles, /redlighte-image-gen/);
  assert.match(styles, /prefers-reduced-motion/);
});
