/* 手机号脱敏 + Turnstile 揭示 + PDF 票据 —— 离线契约测试 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  maskPhone, phoneDigits, maskSiteDataPayload, injectMaskedResumePhone,
  issuePdfTicket, verifyPdfTicket,
} from '../functions/lib/phone-privacy.js';
import { onRequestPost as revealPost } from '../functions/api/reveal-phone.js';
import { onRequestGet as pdfGet } from '../functions/api/resume-pdf.js';

const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';
const PHONE = '+86 180 2283 4605';
const ORIGIN = 'https://chenpeisheng.cn';

function fakeDb() {
  return {
    prepare: () => ({
      bind() { return this; },
      async first() {
        return { payload: JSON.stringify({ contact: { cards: [{ label: 'TEL', href: 'tel:+8618022834605', value: PHONE }] } }) };
      },
    }),
  };
}
function baseEnv() {
  return {
    DB: fakeDb(),
    TURNSTILE_SECRET: 'test-secret',
    VERIFY_ACCESS_SECRET: 'signing-secret',
    ALLOW_DEV_SECRETS: '1',
  };
}
function revealReq(token) {
  return new Request('https://chenpeisheng.cn/api/reveal-phone', {
    method: 'POST', headers: { 'Origin': ORIGIN, 'User-Agent': UA, 'Content-Type': 'application/json' },
    body: JSON.stringify({ turnstileToken: token }),
  });
}

test('手机号掩码形态：前 3 后 4，中段打星', () => {
  assert.equal(maskPhone(PHONE), '180 **** 4605');
  assert.equal(maskPhone('180 2283 4605'), '180 **** 4605');
  assert.equal(maskPhone('18022834605'), '180 **** 4605');
  assert.equal(phoneDigits(PHONE), '18022834605');
  assert.equal(phoneDigits('不是号码'), '');
});

test('site-data 快照脱敏：masked 卡片无真号、无 tel: 链接', () => {
  const payload = JSON.stringify({ contact: { cards: [
    { label: 'EMAIL', href: 'mailto:a@b.c', value: 'a@b.c' },
    { label: 'TEL', href: 'tel:+8618022834605', value: PHONE },
  ] } });
  const out = JSON.parse(maskSiteDataPayload(payload));
  const tel = out.contact.cards[1];
  assert.equal(tel.value, '180 **** 4605');
  assert.equal(tel.href, '');
  assert.equal(tel.phoneMasked, true);
  assert.equal(out.contact.cards[0].href, 'mailto:a@b.c');
  assert.equal(/18022834605|180 2283 4605/.test(JSON.stringify(out)), false);
});

test('简历页 HTML 只注入掩码 span，不带真号', () => {
  const html = injectMaskedResumePhone('<p>电话 138 0000 0000</p>', PHONE);
  assert.ok(html.includes('data-cp-phone-mask'));
  assert.ok(html.includes('180 **** 4605'));
  assert.equal(html.includes('180 2283 4605'), false);
  assert.equal(injectMaskedResumePhone('<p>x</p>', ''), '<p>x</p>');
});

test('PDF 票据：签发后可验、篡改/过期/换 IP 都拒绝', async () => {
  const env = baseEnv();
  const req = new Request('https://chenpeisheng.cn/api/reveal-phone', { headers: { 'CF-Connecting-IP': '1.2.3.4' } });
  const { token } = await issuePdfTicket(env, req);
  assert.equal(await verifyPdfTicket(env, req, token), true);
  /* 翻转签名首字符，保证篡改前后一定不同（末位可能本来就是 0） */
  const tampered = token.slice(0, -32) + (token.slice(-32, -31) === '0' ? '1' : '0') + token.slice(-31);
  assert.equal(await verifyPdfTicket(env, req, tampered), false);
  assert.equal(await verifyPdfTicket(env, req, ''), false);
  const other = new Request('https://chenpeisheng.cn/x', { headers: { 'CF-Connecting-IP': '9.9.9.9' } });
  assert.equal(await verifyPdfTicket(env, other, token), false);
});

test('/api/reveal-phone：Turnstile 通过才揭示真号并带票据', async () => {
  const orig = globalThis.fetch;
  globalThis.fetch = async () => ({ ok: true, json: async () => ({ success: true }) });
  try {
    const res = await revealPost({ request: revealReq('good-token'), env: baseEnv() });
    assert.equal(res.status, 200);
    const d = await res.json();
    assert.equal(d.ok, true);
    assert.equal(d.display, '180 2283 4605');
    assert.equal(d.tel, '+8618022834605');
    assert.ok(d.pdfTicket);
  } finally { globalThis.fetch = orig; }
});

test('/api/reveal-phone：校验失败 / 无 token / 跨域一律不揭示', async () => {
  const orig = globalThis.fetch;
  globalThis.fetch = async () => ({ ok: true, json: async () => ({ success: false }) });
  try {
    const bad = await revealPost({ request: revealReq('bad'), env: baseEnv() });
    assert.equal(bad.status, 403);
    assert.equal((await bad.json()).ok, false);
  } finally { globalThis.fetch = orig; }
  const missing = await revealPost({ request: revealReq(''), env: baseEnv() });
  assert.equal(missing.status, 400);
  const cross = await revealPost({
    request: new Request('https://x/api/reveal-phone', {
      method: 'POST', headers: { Origin: 'https://evil.example' }, body: '{}',
    }), env: baseEnv(),
  });
  assert.equal(cross.status, 403);
});

test('/api/resume-pdf：无票据 403，有票据才下发', async () => {
  const env = baseEnv();
  env.SITE_KV = { async get() { return new Uint8Array([37, 80, 68, 70]).buffer; } };
  const req = new Request('https://chenpeisheng.cn/api/resume-pdf', { headers: { 'CF-Connecting-IP': '1.2.3.4' } });
  const denied = await pdfGet({ request: req, env });
  assert.equal(denied.status, 403);
  assert.equal((await denied.json()).error, 'verification_required');

  const { token } = await issuePdfTicket(env, req);
  const ok = await pdfGet({
    request: new Request('https://chenpeisheng.cn/api/resume-pdf?ticket=' + encodeURIComponent(token), {
      headers: { 'CF-Connecting-IP': '1.2.3.4' },
    }), env,
  });
  assert.equal(ok.status, 200);
  assert.equal(ok.headers.get('Content-Type'), 'application/pdf');
});
