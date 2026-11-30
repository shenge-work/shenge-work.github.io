/* 自动投递附加材料 · 全链路回归
   申请（批量）→ 本人邮件批准 → 服务端授权闸门 → 实发 / 无授权拒绝。
   D1 用 node:sqlite 内存库跑真实 SQL，Resend 与静态资源全部 mock。 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';

import { onRequestPost as verifyPost } from '../functions/api/verify-access.js';
import { onRequestPost as approvePost } from '../functions/api/verify-access-approve.js';
import { onRequestPost as deliverPost } from '../functions/api/deliver.js';
import { issueProof } from '../functions/lib/guard.js';
import { DELIVERY_SCOPE } from '../functions/lib/deliver-content.js';

const SCHEMA = readFileSync(new URL('../db/schema.sql', import.meta.url), 'utf8');
const ORIGIN = 'http://127.0.0.1:8877';
const DEVICE = 'dev-flow-0001';
const IP = '203.0.113.9';
const PDF_BYTES = new Uint8Array([0x25, 0x50, 0x44, 0x46]);

function fakeDb() {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec(SCHEMA);
  return {
    prepare(sql) {
      const stmt = sqlite.prepare(sql);
      const make = (params) => ({
        all: async () => ({ results: stmt.all(...params), success: true, meta: {} }),
        first: async (col) => {
          const row = stmt.all(...params)[0];
          if (!row) return null;
          return col ? (row[col] === undefined ? null : row[col]) : row;
        },
        run: async () => ({ success: true, meta: { changes: Number(stmt.run(...params).changes) || 0 } }),
      });
      return Object.assign(make([]), { bind: (...params) => make(params) });
    },
  };
}

function envOf() {
  return {
    DB: fakeDb(),
    ALLOWED_ORIGINS: ORIGIN,
    DEVICE_HASH_PEPPER: 'flow-pepper',
    DELIVER_CHALLENGE_SECRET: 'flow-challenge-secret',
    DELIVER_POW_DIFFICULTY: '0',
    VERIFY_ACCESS_SECRET: 'flow-verify-secret',
    RESEND_API_KEY: 're_flow_key',
    SITE_KV: null,
  };
}

test('批量申请 → 邮件批准 → 带授权投递成功；无授权 / 换设备一律 403', async (t) => {
  const env = envOf();
  const calls = [];
  const original = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    const u = String(url);
    if (u.includes('api.resend.com')) {
      calls.push(JSON.parse(init.body));
      return new Response(JSON.stringify({ id: 'em_flow' }), { status: 200 });
    }
    if (new URL(u).pathname === '/assets/resume/chen-peisheng-resume-2026.pdf') {
      return new Response(PDF_BYTES, { status: 200 });
    }
    return new Response('not found', { status: 404 });
  };
  t.after(() => { globalThis.fetch = original; });

  /* ① 一次批量申请覆盖全部 8 项材料 */
  const applied = await verifyPost({
    env,
    request: new Request(ORIGIN + '/api/verify-access', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: ORIGIN, 'X-Device-Id': DEVICE },
      body: JSON.stringify({
        name: '李四', identity: 'hr', org: '某某科技', contact: 'hr@example.com',
        purpose: 'background', consent: true,
        reason: '我是招聘负责人，需要核验任职佐证材料以完成入职背调。',
        resource: 'resume-material:delivery', scope: DELIVERY_SCOPE,
      }),
    }),
  });
  assert.equal(applied.status, 200);
  const { requestId } = await applied.json();
  assert.match(requestId, /^[0-9a-f]{32}$/);
  assert.match(calls[0].text, /本次批量申请覆盖的材料（共 8 项）/);

  /* 尚未批准就投递 → 403 */
  const proof = await issueProof(env, new Request(ORIGIN + '/api/challenge', {
    headers: { Origin: ORIGIN, 'CF-Connecting-IP': IP },
  }), 'deliver');
  const deliverReq = (body) => new Request(ORIGIN + '/api/deliver', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json', Origin: ORIGIN,
      'X-Device-Id': DEVICE, 'CF-Connecting-IP': IP,
    },
    body: JSON.stringify(Object.assign({ verify: { token: proof.token, nonce: '' } }, body)),
  });
  const base = { to: 'hr@example.com', attachments: ['leavingComein', 'diploma'], access: { id: requestId } };
  const pending = await deliverPost({ env, request: deliverReq(base) });
  assert.equal(pending.status, 403);
  assert.equal((await pending.json()).error, 'materials_locked');

  /* ② 本人点邮件里的签名链接批准 */
  const notice = calls[0].text;
  const link = notice.match(/https?:\/\/\S+\/api\/verify-access-approve\?\S+/);
  assert.ok(link, '通知邮件里没有审批链接');
  const u = new URL(link[0]);
  const approved = await approvePost({
    env,
    request: new Request(u.toString(), {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        id: u.searchParams.get('id'), exp: u.searchParams.get('exp'),
        sig: u.searchParams.get('sig'), decision: 'approve',
      }).toString(),
    }),
  });
  assert.match(await approved.text(), /已批准解锁/);

  /* ③ 同一设备带授权投递 → 201，邮件正文标注未取到的材料 */
  const ok = await deliverPost({ env, request: deliverReq(base) });
  assert.equal(ok.status, 201);
  const sent = calls[calls.length - 1];
  assert.match(sent.html, /附件清单/);
  assert.match(sent.html, /离职证明 · 进门财经.*待补充/);

  /* ④ 换设备 / 不带授权 → 仍然 403（授权不可转发，也不能靠勾选绕过） */
  const noAccess = await deliverPost({
    env,
    request: deliverReq({ to: 'hr@example.com', attachments: ['idCard'] }),
  });
  assert.equal(noAccess.status, 403);
  const otherDevice = await deliverPost({
    env,
    request: new Request(ORIGIN + '/api/deliver', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json', Origin: ORIGIN,
        'X-Device-Id': 'another-device', 'CF-Connecting-IP': IP,
      },
      body: JSON.stringify(Object.assign({}, base, { verify: { token: proof.token, nonce: '' } })),
    }),
  });
  assert.equal(otherDevice.status, 403);
  assert.equal((await otherDevice.json()).error, 'materials_locked');
});
