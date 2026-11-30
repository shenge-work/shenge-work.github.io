/* 手机号公开脱敏 + PDF 下载票据
   ──────────────────────────────────────────────────────────────
   公开响应（/data/site-data.js、/resume 页面 HTML）只能出现掩码
   180 **** 4605；真号只留在 D1 后台，由 /api/reveal-phone 在
   Turnstile 通过后按需下发，并附带一张短期票据供 PDF 下载。

   所有函数都是纯函数 / 无状态 WebCrypto，便于单测。 */

import { hmacHex, ipTag, proofSecret } from './guard.js';

export const PHONE_PLACEHOLDERS = [
  '+86 138 0000 0000',
  '+8613800000000',
  '138 0000 0000',
  '13800000000',
];

/* 从各种展示形态里抽出 11 位大陆手机号；不是合法号就返回空串 */
export function phoneDigits(phone) {
  const s = String(phone || '').replace(/[^\d+]/g, '');
  const local = s.replace(/^\+?86(?=1\d{10}$)/, '');
  return /^1\d{10}$/.test(local) ? local : '';
}

/* 180 2283 4605 → 180 **** 4605 */
export function maskPhone(phone) {
  const local = phoneDigits(phone);
  if (!local) return String(phone || '');
  return local.slice(0, 3) + ' **** ' + local.slice(-4);
}

/* 把 site-data 的 JSON 文本里的 tel 卡片改成掩码：
   value 换掩码、href 清空（不暴露 tel: 真号）、打上 phoneMasked 标记，
   让前端知道这张卡要渲染「揭示」按钮。 */
export function maskSiteDataPayload(payloadText) {
  let data;
  try { data = JSON.parse(payloadText); } catch (e) { return payloadText; }
  const cards = data && data.contact && data.contact.cards;
  if (!Array.isArray(cards)) return payloadText;
  let changed = false;
  for (const c of cards) {
    if (!c || typeof c.href !== 'string' || !/^tel:/i.test(c.href)) continue;
    const masked = maskPhone(c.value || c.href.slice(4));
    if (masked === c.value && !c.href) continue;
    c.value = masked;
    c.href = '';
    c.phoneMasked = true;
    changed = true;
  }
  return changed ? JSON.stringify(data) : payloadText;
}

/* 简历页 HTML：把占位串换成带标记的掩码号码 */
export function injectMaskedResumePhone(html, phone) {
  const masked = maskPhone(phone);
  if (!masked || !phoneDigits(phone)) return String(html || '');
  const span = '<span class="cp-phone-mask" data-cp-phone-mask>' + masked + '</span>';
  let out = String(html || '');
  for (const ph of PHONE_PLACEHOLDERS) out = out.split(ph).join(span);
  return out;
}

/* PDF 下载票据：<用途>.<过期秒>.<IP标签>.<HMAC>
   绑定 IP、15 分钟过期，签名密钥复用现有 proof 密钥链，不引入新配置。 */
export const PDF_TICKET_TTL = 15 * 60;

export async function issuePdfTicket(env, request) {
  const secret = proofSecret(env);
  if (!secret) throw new Error('签名密钥未配置');
  const exp = Math.floor(Date.now() / 1000) + PDF_TICKET_TTL;
  const tag = await ipTag(request, env, 12);
  const payload = ['pdf', exp, tag].join('.');
  const sig = (await hmacHex(secret, payload)).slice(0, 32);
  return { token: payload + '.' + sig, expiresAt: exp * 1000 };
}

export async function verifyPdfTicket(env, request, token) {
  const raw = String(token || '');
  const parts = raw.split('.');
  if (parts.length !== 4) return false;
  const [purpose, expRaw, tag, sig] = parts;
  if (purpose !== 'pdf') return false;
  const exp = Number(expRaw);
  if (!Number.isFinite(exp) || exp * 1000 < Date.now()) return false;
  const secret = proofSecret(env);
  if (!secret) return false;
  const expect = (await hmacHex(secret, [purpose, expRaw, tag].join('.'))).slice(0, 32);
  if (sig.length !== expect.length) return false;
  let diff = 0;
  for (let i = 0; i < sig.length; i++) diff |= sig.charCodeAt(i) ^ expect.charCodeAt(i);
  if (diff !== 0) return false;
  const now = await ipTag(request, env, 12);
  return now === tag;
}
