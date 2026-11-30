/* /api/resume-pdf —— 下发云端简历 PDF（带真实手机号）
   ──────────────────────────────────────────────────────────────
   这份 PDF 是明文真号，不能裸奔：必须带 Turnstile 通过后签发的短期票据
   （/api/reveal-phone 返回的 pdfTicket）。票据绑定 IP、15 分钟过期；
   再叠一层按 IP 的下载限流，避免被脚本反复刷。

   KV 里有真实 PDF 就直接下发；没有则回落到仓库里的脱敏副本，
   保证「后台没上传」也不会 404。
   ────────────────────────────────────────────────────────────── */
import { RESUME_PDF_NAME, RESUME_PDF_PATH } from '../lib/deliver-content.js';
import { pdfHeaders, readResumePdfFromKv } from '../lib/resume-pdf.js';
import { verifyPdfTicket } from '../lib/phone-privacy.js';
import { clientIp, limit, hourKey, json } from '../lib/guard.js';

export async function onRequestGet({ request, env }) {
  const ticket = new URL(request.url).searchParams.get('ticket') || '';
  const valid = await verifyPdfTicket(env, request, ticket);
  if (!valid) {
    return json({
      ok: false,
      error: 'verification_required',
      message: '请先完成人机校验后再下载简历',
    }, null, 403);
  }

  const hit = await limit(env, [
    { bucket: 'pdf:ip:' + clientIp(request), window: hourKey(), limit: 10, ttl: 4200 },
  ]);
  if (hit) {
    return json({ ok: false, error: 'rate_limited', message: '下载过于频繁，请稍后再试' }, null, 429);
  }

  const kvBytes = await readResumePdfFromKv(env);
  if (kvBytes) {
    return new Response(kvBytes, { status: 200, headers: pdfHeaders(RESUME_PDF_NAME) });
  }

  const resp = await fetch(new URL(RESUME_PDF_PATH, request.url)).catch(() => null);
  if (!resp || !resp.ok) return new Response('Not found', { status: 404 });
  const headers = pdfHeaders(RESUME_PDF_NAME);
  headers['Cache-Control'] = 'private, max-age=60';
  headers['X-Content-Source'] = 'fallback';
  return new Response(await resp.arrayBuffer(), { status: 200, headers });
}
