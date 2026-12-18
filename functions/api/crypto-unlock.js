/* ──────────────────────────────────────────────────────────────────────
   暗号解锁 API · Cloudflare Pages Function（路由 /api/crypto-unlock）
   ──────────────────────────────────────────────────────────────────────
   把「申请 → 邮件审批」的加密材料授权，替换成「输暗号即授权」的轻量门槛：

   前端在锁芯面板输入暗号 → 前端算出 SHA-256 哈希 → POST 到这里 →
   服务端比对白名单（functions/lib/crypto-keys.js）→ 命中则：
     ① 在 verify_access_requests 写一条 status='approved' 的记录
        （暗号校验代替了人工邮件审批），approved_at = 现在；
     ② 复用 issueAssets 签发短时效签名链接（绑定这条记录的 id + 设备）。
   后续取流 / 续签 / 限流 / 设备绑定全部走原有 /api/secure-asset，
   安全模型不变，只是「谁来批准」从「本人邮件点链接」变成了「暗号」。

   接口：
     POST /api/crypto-unlock { hash, resource, device? }
       → { ok:true, assets:[...], expiresAt, assetRefreshIn }
       → { ok:false, error:'bad_key' | 'bad_request' | ... }
     OPTIONS → 204（CORS 预检）

   防滥用：
     · 暗号哈希命中才写记录，未命中统一返回 bad_key，不透露资源是否存在；
     · D1 rate_limits：每 IP 10 分钟限试 N 次（防爆破暗号）；
     · 设备绑定与 24 小时过期沿用 approvalState / secure-asset 的既有语义。

   环境变量：
     SECURE_ASSET_SECRET  可选（签发资产链接密钥，缺省沿用审批密钥）
     VERIFY_ACCESS_SECRET 可选（审批 / 资产签名密钥兜底）
     DEVICE_HASH_PEPPER   可选（限流 IP 哈希盐）
     ALLOWED_ORIGINS      可选，逗号分隔来源白名单
   ────────────────────────────────────────────────────────────────────── */

import { canUnlock } from '../lib/crypto-keys.js';
import { secretValue } from '../lib/secret.js';
import { newRequestId } from '../lib/verify-access-token.js';
import { issueAssets, isValidResource } from '../lib/secure-access.js';

const JSON_HEADERS = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' };

const HASH_RE = /^[0-9a-f]{64}$/i;
const RESOURCE_RE = /^([a-z][a-z0-9-]{1,30}):([a-z0-9_-]{1,40})$/i;
const MAX_DEVICE_ID = 64;

const DEFAULT_ORIGINS = [
  'https://chenpeisheng.cn',
  'https://shenge-work.pages.dev',
  '*.shenge-work.pages.dev',
  'http://localhost:8000',
  'http://127.0.0.1:8000',
  'http://localhost:8080',
  'http://127.0.0.1:8080',
  'http://localhost:8877',
  'http://127.0.0.1:8877',
];

const IP_WINDOW_MS = 600000;   // 10 分钟
const IP_LIMIT = 12;           // 每 10 分钟最多试 12 次（暗号试错容忍度）

function allowedOrigins(env) {
  return String(env.ALLOWED_ORIGINS || DEFAULT_ORIGINS.join(','))
    .split(',').map((s) => s.trim()).filter(Boolean);
}

function isAllowedOrigin(origin, allow) {
  const o = String(origin || '').trim();
  if (!o) return false;
  const host = o.replace(/^https?:\/\//, '');
  return allow.some((rule) => {
    if (rule === o) return true;
    if (rule.indexOf('*.') === 0) {
      const suffix = rule.slice(1);
      return host.length > suffix.length && host.slice(-suffix.length) === suffix;
    }
    return false;
  });
}

function corsHeaders(origin, allow) {
  const acao = isAllowedOrigin(origin, allow) ? String(origin).trim() : '';
  const h = {
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, X-Device-Id',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
  if (acao) h['Access-Control-Allow-Origin'] = acao;
  return h;
}

function json(body, extra, status) {
  return new Response(JSON.stringify(body), {
    status: status || 200,
    headers: Object.assign({}, JSON_HEADERS, extra || {}),
  });
}

function clean(s, max) {
  return Array.from(String(s == null ? '' : s)
    .replace(/[\u0000-\u0008\u000b-\u001f\u007f\u200b\u200c\u200e\u200f\u2060\u202a-\u202e\ufeff]/g, '')
    .trim())
    .slice(0, max).join('');
}

function ipOf(request) {
  const xff = request.headers.get('CF-Connecting-IP') || request.headers.get('X-Forwarded-For') || '';
  return (xff.split(',')[0] || 'unknown').trim();
}

async function ipHash(request, env) {
  try {
    const pepper = secretValue(env, ['DEVICE_HASH_PEPPER'], 'dev-only-pepper-change-me');
    if (!pepper) return 'unknown';
    const key = await crypto.subtle.importKey(
      'raw', new TextEncoder().encode(pepper), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']
    );
    const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(ipOf(request)));
    return Array.from(new Uint8Array(sig)).map((b) => b.toString(16).padStart(2, '0')).join('').slice(0, 16);
  } catch (e) {
    return 'unknown';
  }
}

async function gate(db, bucket, window, limit, ttlSeconds) {
  const expires = Date.now() + Math.max(60, ttlSeconds) * 1000;
  const row = await db.prepare(
    `INSERT INTO rate_limits (bucket, window, count, expires_at)
     VALUES (?, ?, 1, ?)
     ON CONFLICT (bucket, window) DO UPDATE SET
       count = rate_limits.count + 1,
       expires_at = excluded.expires_at
     WHERE rate_limits.count < ?
     RETURNING count`
  ).bind(bucket, window, expires, limit).first();
  return row ? Number(row.count) : null;
}

export async function onRequestOptions(context) {
  const origin = context.request.headers.get('Origin') || '';
  return new Response(null, { status: 204, headers: corsHeaders(origin, allowedOrigins(context.env)) });
}

export async function onRequestPost(context) {
  const { request, env } = context;
  const origin = request.headers.get('Origin') || '';
  const allow = allowedOrigins(env);
  const cors = corsHeaders(origin, allow);
  if (origin && !isAllowedOrigin(origin, allow)) {
    return json({ ok: false, error: 'origin_not_allowed' }, cors, 403);
  }

  let body = {};
  try { body = await request.json(); } catch (e) { body = null; }
  if (!body || typeof body !== 'object') {
    return json({ ok: false, error: 'bad_request', message: '请求体不是合法 JSON' }, cors, 400);
  }

  const hash = clean(body.hash, 64).toLowerCase();
  if (!HASH_RE.test(hash)) {
    return json({ ok: false, error: 'bad_request', message: '缺少暗号' }, cors, 400);
  }
  const resource = clean(body.resource, 80);
  if (!RESOURCE_RE.test(resource)) {
    return json({ ok: false, error: 'bad_request', message: '缺少资源标识' }, cors, 400);
  }
  if (!isValidResource(resource)) {
    return json({ ok: false, error: 'bad_request', message: '申请的资源不存在' }, cors, 400);
  }

  /* 限流：防爆破暗号。D1 异常时跳过（可用性优先） */
  if (env.DB) {
    try {
      const hashIp = await ipHash(request, env);
      const now = Date.now();
      const win = Math.floor(now / IP_WINDOW_MS);
      const winEnd = (win + 1) * IP_WINDOW_MS;
      const r = await gate(env.DB, 'crypto-unlock:ip:' + hashIp, String(win), IP_LIMIT,
        Math.ceil((winEnd - now) / 1000) + 60);
      if (r === null) {
        return json({
          ok: false, error: 'rate_limited',
          message: '尝试次数过多，请 10 分钟后再试',
          retryAfter: Math.max(1, Math.ceil((winEnd - now) / 1000)),
        }, cors, 429);
      }
    } catch (e) {
      /* 限流表不可用则跳过 */
    }
  }

  /* 暗号比对：命中才继续；未命中统一 bad_key，不泄露资源是否存在 */
  if (!canUnlock(resource, hash)) {
    return json({ ok: false, error: 'bad_key', message: '暗号不对' }, cors, 200);
  }

  /* 无 D1 无法写审批记录 / 签发资产链接 → fail-closed */
  if (!env.DB) {
    return json({ ok: false, error: 'db_not_bound', message: '服务端未启用数据库' }, cors, 503);
  }

  const dev = clean(request.headers.get('X-Device-Id'), MAX_DEVICE_ID);
  const now = Date.now();

  /* 写一条「暗号即授权」的 approved 记录，替代人工邮件审批 */
  const id = newRequestId();
  try {
    await env.DB.prepare(
      `INSERT INTO verify_access_requests
         (id, school_id, name, identity, org, contact, purpose, reason, meta, device_hash, created_at, status, approved_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'approved', ?)`
    ).bind(
      id, resource,
      'crypto-unlock', 'crypto-unlock', '', '', 'crypto-unlock', 'crypto-unlock',
      JSON.stringify({ deviceId: dev, via: 'crypto-unlock' }),
      await ipHash(request, env),
      now, now
    ).run();
  } catch (e) {
    console.warn('[crypto-unlock] 写授权记录失败', (e && e.message) || e);
    return json({ ok: false, error: 'db_error', message: '授权记录写入失败' }, cors, 503);
  }

  /* 签发资产链接：绑定刚写的 approved 记录 id + 设备，24 小时后过期 */
  try {
    const expiresAt = now + 24 * 3600 * 1000;
    const issued = await issueAssets({
      origin: new URL(request.url).origin,
      rid: id, dev, resource, env,
      approvalExpiresAt: expiresAt,
    });
    return json({
      ok: true,
      status: 'approved',
      resource,
      expiresAt,
      assets: issued.assets,
      assetRefreshIn: issued.refreshIn,
      assetUrlTtl: issued.ttl,
    }, cors, 200);
  } catch (e) {
    console.warn('[crypto-unlock] 签发资产链接失败', (e && e.message) || e);
    return json({ ok: false, error: 'issue_failed', message: '材料链接签发失败' }, cors, 503);
  }
}
