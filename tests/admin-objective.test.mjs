/* 求职意向板块开关：后台配置 + 公开只读下发
   ──────────────────────────────────────────────────────────────
   全部用内存 D1 + 假会话，不连云函数、不碰生产库。
   关键口径：未配置 / 非法值一律 false（默认隐藏）；后台开关公开站必须立刻读到；
   访客端没有任何写入口，POST 只走后台鉴权 + CSRF。 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { signSession, COOKIE, TTL } from '../functions/lib/admin-auth.js';
import { onRequestGet as publicGet } from '../functions/api/objective.js';
import { onRequestGet as adminGet, onRequestPost as adminPost } from '../functions/api/admin/objective.js';

const ORIGIN = 'https://chenpeisheng.cn';
const SCHEMA = readFileSync(new URL('../db/schema.sql', import.meta.url), 'utf8');
const SECRET = 'test-admin-session-secret';

function fakeDb() {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec(SCHEMA);
  return {
    raw: sqlite,
    prepare(sql) {
      const stmt = sqlite.prepare(sql);
      const make = (params) => ({
        all: async () => ({ results: stmt.all(...params), success: true, meta: {} }),
        first: async (col) => {
          const row = stmt.all(...params)[0];
          if (!row) return null;
          return col ? (row[col] === undefined ? null : row[col]) : row;
        },
        run: async () => {
          const info = stmt.run(...params);
          return { success: true, meta: { changes: Number(info && info.changes) || 0 } };
        },
      });
      return Object.assign(make([]), { bind: (...params) => make(params) });
    },
  };
}

function envOf(db) {
  return {
    DB: db || fakeDb(),
    ADMIN_SESSION_SECRET: SECRET,
    ADMIN_PASSWORD: 'unused-emergency-password',
    ALLOWED_ORIGINS: ORIGIN,
  };
}

async function cookieOf(env) {
  const exp = Math.floor(Date.now() / 1000) + TTL;
  return COOKIE + '=' + (await signSession(env, exp));
}

function req(path, opts = {}) {
  return new Request(ORIGIN + path, {
    method: opts.method || 'GET',
    headers: opts.headers || {},
    body: opts.body,
  });
}

/* ── 公开 GET /api/objective ───────────────────────────────────── */

test('/api/objective：没配置过默认 false（隐藏），缓存 60s 且跨域可读', async () => {
  const res = await publicGet({ request: req('/api/objective', { headers: { Origin: ORIGIN } }), env: envOf() });
  assert.equal(res.status, 200);
  const d = await res.json();
  assert.equal(d.ok, true);
  assert.equal(d.visible, false, '默认必须不显示');
  assert.equal(res.headers.get('Cache-Control'), 'public, max-age=60');
  assert.equal(res.headers.get('Access-Control-Allow-Origin'), '*');
});

test('/api/objective：读到后台开关；存了非法值 / 脏 JSON 一律回落 false', async () => {
  const env = envOf();
  await env.DB.prepare("INSERT INTO admin_config (key, value, updated_at) VALUES ('objective', ?, ?)")
    .bind(JSON.stringify({ visible: true }), Date.now()).run();
  let d = await (await publicGet({ request: req('/api/objective'), env })).json();
  assert.equal(d.visible, true);

  await env.DB.prepare("UPDATE admin_config SET value = ? WHERE key = 'objective'")
    .bind(JSON.stringify({ visible: 'yes' })).run();
  d = await (await publicGet({ request: req('/api/objective'), env })).json();
  assert.equal(d.visible, false, '非布尔 visible 必须回落 false');

  await env.DB.prepare("UPDATE admin_config SET value = ? WHERE key = 'objective'")
    .bind('{broken').run();
  d = await (await publicGet({ request: req('/api/objective'), env })).json();
  assert.equal(d.ok, false);
  assert.equal(d.visible, false, '脏数据必须回落 false');
});

test('/api/objective：没绑定 D1 也返回 false，不抛错', async () => {
  const res = await publicGet({ request: req('/api/objective'), env: {} });
  assert.equal(res.status, 200);
  const d = await res.json();
  assert.equal(d.ok, false);
  assert.equal(d.visible, false);
});

/* ── 后台 GET /api/admin/objective ────────────────────────────── */

test('/api/admin/objective：未登录 401', async () => {
  const res = await adminGet({ request: req('/api/admin/objective'), env: envOf() });
  assert.equal(res.status, 401);
});

test('/api/admin/objective：登录后返回当前开关（默认 false）', async () => {
  const env = envOf();
  const res = await adminGet({
    request: req('/api/admin/objective', { headers: { Cookie: await cookieOf(env) } }),
    env,
  });
  assert.equal(res.status, 200);
  const d = await res.json();
  assert.equal(d.ok, true);
  assert.equal(d.visible, false);
});

/* ── 后台 POST /api/admin/objective ───────────────────────────── */

test('/api/admin/objective：未登录 401，缺 CSRF 头 403', async () => {
  const env = envOf();
  const anon = await adminPost({
    request: req('/api/admin/objective', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ visible: true }) }),
    env,
  });
  assert.equal(anon.status, 401);

  const noCsrf = await adminPost({
    request: req('/api/admin/objective', { method: 'POST', headers: { Cookie: await cookieOf(env), 'Content-Type': 'application/json' }, body: JSON.stringify({ visible: true }) }),
    env,
  });
  assert.equal(noCsrf.status, 403, '缺 X-Admin-Request 必须被 CSRF 挡下');
});

test('/api/admin/objective：开启后公开站立刻读到 true，再关闭回到 false', async () => {
  const env = envOf();
  const cookie = await cookieOf(env);
  const post = (visible) => adminPost({
    request: req('/api/admin/objective', {
      method: 'POST',
      headers: { Cookie: cookie, 'Content-Type': 'application/json', 'X-Admin-Request': '1' },
      body: JSON.stringify({ visible }),
    }),
    env,
  });

  const on = await post(true);
  assert.equal(on.status, 200);
  assert.equal((await on.json()).visible, true);
  let pub = await (await publicGet({ request: req('/api/objective'), env })).json();
  assert.equal(pub.visible, true, '后台开启后公开站必须立刻读到');

  const off = await post(false);
  assert.equal(off.status, 200);
  assert.equal((await off.json()).visible, false);
  pub = await (await publicGet({ request: req('/api/objective'), env })).json();
  assert.equal(pub.visible, false, '后台关闭后公开站必须回到隐藏');
});

test('/api/admin/objective：非布尔参数被拒，且不覆盖原配置', async () => {
  const env = envOf();
  const cookie = await cookieOf(env);
  await env.DB.prepare("INSERT INTO admin_config (key, value, updated_at) VALUES ('objective', ?, ?)")
    .bind(JSON.stringify({ visible: true }), Date.now()).run();

  for (const body of [null, { visible: 'true' }, { visible: 1 }, {}, { visible: null }]) {
    const bad = await adminPost({
      request: req('/api/admin/objective', {
        method: 'POST',
        headers: { Cookie: cookie, 'Content-Type': 'application/json', 'X-Admin-Request': '1' },
        body: JSON.stringify(body),
      }),
      env,
    });
    assert.equal(bad.status, 400, JSON.stringify(body));
  }
  const row = await env.DB.prepare("SELECT value FROM admin_config WHERE key = 'objective'").first();
  assert.equal(JSON.parse(row.value).visible, true, '被拒的非法值不能覆盖原配置');
});
