/* /api/reveal-phone —— Turnstile 通过后揭示真实手机号
   ──────────────────────────────────────────────────────────────
   公开页面只出掩码 180 **** 4605；这里在人机校验通过后才从 D1 读真号，
   并顺带签发一张 15 分钟的 PDF 下载票据（/api/resume-pdf 需要）。

   POST { turnstileToken } → { ok:true, phone, display, tel, pdfTicket, expiresAt }
   fail-closed：Turnstile 未配置 / 校验失败 / 限流，一律不下发真号。
   ────────────────────────────────────────────────────────────── */
import {
  allowedOrigins, corsHeaders, isAllowedOrigin, json, clientIp,
  limit, hourKey, dayKey, tooLarge,
} from '../lib/guard.js';
import { verifyTurnstile } from '../lib/turnstile.js';
import { resumePhone } from '../lib/resume-inject.js';
import { phoneDigits, issuePdfTicket } from '../lib/phone-privacy.js';

export async function onRequestOptions({ request, env }) {
  const allow = allowedOrigins(env);
  return new Response(null, {
    status: 204,
    headers: corsHeaders(request.headers.get('Origin'), allow, 'POST, OPTIONS'),
  });
}

export async function onRequestPost({ request, env }) {
  const origin = request.headers.get('Origin') || '';
  const allow = allowedOrigins(env);
  if (!isAllowedOrigin(origin, allow)) {
    return json({ ok: false, error: 'origin_not_allowed' }, corsHeaders(origin, allow, 'POST, OPTIONS'), 403);
  }
  const cors = corsHeaders(origin, allow, 'POST, OPTIONS');
  if (tooLarge(request)) {
    return json({ ok: false, error: 'payload_too_large' }, cors, 413);
  }

  let body;
  try { body = await request.json(); } catch (e) {
    return json({ ok: false, error: 'bad_request' }, cors, 400);
  }
  const token = String((body && body.turnstileToken) || '');

  /* 揭示真号是敏感动作：Turnstile 缺配置或校验失败都 fail-closed */
  const trust = await verifyTurnstile(env, token, clientIp(request));
  if (trust !== 'ok') {
    const status = trust === 'unconfigured' ? 503 : (trust === 'missing' ? 400 : 403);
    return json({ ok: false, error: 'verification_' + trust, message: '人机校验未通过，请重试' }, cors, status);
  }

  const hit = await limit(env, [
    { bucket: 'reveal:ip:' + clientIp(request), window: hourKey(), limit: 20, ttl: 4200 },
    { bucket: 'reveal:all', window: dayKey(), limit: 500, ttl: 86400 },
  ]);
  if (hit) {
    return json({ ok: false, error: 'rate_limited', message: '请求过于频繁，请稍后再试' }, cors, 429);
  }

  const phone = await resumePhone(env);
  const digits = phoneDigits(phone);
  if (!digits) {
    return json({ ok: false, error: 'phone_unavailable', message: '号码暂不可用' }, cors, 503);
  }

  let ticket;
  try { ticket = await issuePdfTicket(env, request); } catch (e) {
    return json({ ok: false, error: 'server_misconfigured' }, cors, 503);
  }

  const local = digits.replace(/^(\d{3})(\d{4})(\d{4})$/, '$1 $2 $3');
  return json({
    ok: true,
    phone: '+86 ' + local,
    display: local,
    tel: '+86' + digits,
    pdfTicket: ticket.token,
    expiresAt: ticket.expiresAt,
  }, cors, 200);
}
