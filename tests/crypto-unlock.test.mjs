/* 暗号解锁 API（/api/crypto-unlock）回归测试
   覆盖：参数校验 / 资源白名单 / 全局与局部暗号比对 / 限流 / Origin 校验 /
   无数据库 fail-closed / 签发签名链接与现有 secure-asset 链路对齐。 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { onRequestPost, onRequestOptions } from '../functions/api/crypto-unlock.js';
import { canUnlock } from '../functions/lib/crypto-keys.js';

const SCHEMA = readFileSync(new URL('../db/schema.sql', import.meta.url), 'utf8');
const ORIGIN = 'http://127.0.0.1:8877';
const DEVICE = 'device-crypto-A';

/* 与 functions/lib/crypto-keys.js 对齐的哈希（明文不入库，仅测试对照） */
const GLOBAL_HASH = '58cbc07ba2d73e6be918dbdcc9b125183a5c840874b1ebf7feffbbc63872b66b';
const MATERIAL_HASH = '2c458ddba735d107dd682c014e9c35ab805a54c05993ebf5b37704d356330636';
const BAD_HASH = '0'.repeat(64);

const RESOURCE = 'company-material:comein';

function liveDb() {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec(SCHEMA);
  return {
    prepare(sql) {
      const stmt = sqlite.prepare(sql);
      const make = (params) => ({
        all: async () => ({ results: stmt.all(...params), success: true, meta: {} }),
        first: async () => stmt.all(...params)[0] || null,
        run: async () => ({ success: true, meta: { changes: Number(stmt.run(...params).changes) || 0 } }),
      });
      return Object.assign(make([]), { bind: (...params) => make(params) });
    },
  };
}

function envOf(db = liveDb()) {
  return {
    DB: db,
    ALLOWED_ORIGINS: ORIGIN,
    DEVICE_HASH_PEPPER: 'test-pepper-crypto',
    VERIFY_ACCESS_SECRET: 'test-approval-secret',
  };
}

function post(env, body, origin = ORIGIN) {
  return onRequestPost({
    env,
    request: new Request(ORIGIN + '/api/crypto-unlock', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json', Origin: origin,
        'X-Device-Id': DEVICE,
      },
      body: JSON.stringify(body),
    }),
  });
}

/* ── 口令白名单单元 ────────────────────────────────────────── */

test('口令白名单：全局通吃，局部暗号按资源类型放行，错哈希拒绝', () => {
  assert.equal(canUnlock(RESOURCE, GLOBAL_HASH), true);
  assert.equal(canUnlock('resume-material:delivery', GLOBAL_HASH), true);
  assert.equal(canUnlock(RESOURCE, MATERIAL_HASH), true);
  assert.equal(canUnlock('school-verify:xinhua', MATERIAL_HASH), true);
  assert.equal(canUnlock(RESOURCE, BAD_HASH), false);
  assert.equal(canUnlock('', GLOBAL_HASH), true); // 全局暗号不依赖资源
  assert.equal(canUnlock(RESOURCE, ''), false);
});

/* ── 参数与资源校验 ────────────────────────────────────────── */

test('缺 hash / 非法 hash → bad_request 400', async () => {
  const env = envOf();
  const r1 = await post(env, { resource: RESOURCE });
  assert.equal(r1.status, 400);
  assert.equal((await r1.json()).error, 'bad_request');

  const r2 = await post(env, { hash: 'not-a-hash', resource: RESOURCE });
  assert.equal(r2.status, 400);
});

test('非法 / 未注册 resource → bad_request 400，不写授权记录', async () => {
  const env = envOf();
  for (const bad of ['', 'company-material:not-exist', '../../etc/passwd', 'resume-material:unknown']) {
    const r = await post(env, { hash: GLOBAL_HASH, resource: bad });
    assert.equal(r.status, 400, bad);
    assert.equal((await r.json()).error, 'bad_request');
  }
  const count = await env.DB.prepare('SELECT COUNT(*) AS n FROM verify_access_requests').first();
  assert.equal(count.n, 0);
});

test('Origin 不在白名单 → 403', async () => {
  const env = envOf();
  const r = await post(env, { hash: GLOBAL_HASH, resource: RESOURCE }, 'https://evil.example.com');
  assert.equal(r.status, 403);
  assert.equal((await r.json()).error, 'origin_not_allowed');
});

test('OPTIONS 预检返回 204 并带 CORS 头', async () => {
  const env = envOf();
  const r = await onRequestOptions({
    env,
    request: new Request(ORIGIN + '/api/crypto-unlock', {
      method: 'OPTIONS', headers: { Origin: ORIGIN },
    }),
  });
  assert.equal(r.status, 204);
  assert.equal(r.headers.get('Access-Control-Allow-Methods'), 'POST, OPTIONS');
});

/* ── 暗号比对与签发 ────────────────────────────────────────── */

test('错误暗号 → bad_key（200），不泄露资源是否存在，不落库', async () => {
  const env = envOf();
  const r = await post(env, { hash: BAD_HASH, resource: RESOURCE });
  assert.equal(r.status, 200);
  const d = await r.json();
  assert.equal(d.ok, false);
  assert.equal(d.error, 'bad_key');
  const count = await env.DB.prepare('SELECT COUNT(*) AS n FROM verify_access_requests').first();
  assert.equal(count.n, 0);
});

test('全局暗号命中 → 写 approved 记录并签发签名链接', async () => {
  const env = envOf();
  const r = await post(env, { hash: GLOBAL_HASH, resource: RESOURCE });
  assert.equal(r.status, 200);
  const d = await r.json();
  assert.equal(d.ok, true);
  assert.equal(d.status, 'approved');
  assert.equal(d.resource, RESOURCE);
  assert.equal(d.assets.length, 1); // comein 有 1 份 available 离职证明
  const u = new URL(d.assets[0].url);
  assert.equal(u.pathname, '/api/secure-asset');
  assert.match(u.searchParams.get('sig'), /^[0-9a-f]{64}$/);
  assert.equal(Number(u.searchParams.get('exp')), Math.floor(Date.now() / 1000) + 300);
  assert.ok(!d.assets[0].url.includes('myqcloud.com'), '不能暴露对象存储裸地址');

  const row = await env.DB.prepare('SELECT * FROM verify_access_requests WHERE school_id = ?').bind(RESOURCE).first();
  assert.ok(row, '应写入一条授权记录');
  assert.equal(row.status, 'approved');
  assert.ok(Number(row.approved_at) > 0);
  assert.match(row.meta, /crypto-unlock/);
});

test('材料局部暗号命中材料资源 → 同样签发链接', async () => {
  const env = envOf();
  const r = await post(env, { hash: MATERIAL_HASH, resource: RESOURCE });
  assert.equal(r.status, 200);
  const d = await r.json();
  assert.equal(d.ok, true);
  assert.equal(d.assets.length, 1);
});

test('无数据库绑定 → fail-closed 503，不签发链接', async () => {
  const env = { ...envOf() };
  delete env.DB;
  const r = await post(env, { hash: GLOBAL_HASH, resource: RESOURCE });
  assert.equal(r.status, 503);
  assert.equal((await r.json()).error, 'db_not_bound');
});

/* ── 限流 ─────────────────────────────────────────────────── */

test('同一 IP 超限 → 429 rate_limited', async () => {
  const env = envOf();
  let last = null;
  // IP_LIMIT=12：前 12 次放行（bad_key），第 13 次起限流
  for (let i = 0; i < 13; i++) {
    last = await post(env, { hash: BAD_HASH, resource: RESOURCE });
  }
  assert.equal(last.status, 429);
  const d = await last.json();
  assert.equal(d.error, 'rate_limited');
  assert.ok(d.retryAfter > 0);
});
