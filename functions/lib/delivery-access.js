/* ──────────────────────────────────────────────────────────────────────
   自动投递附加材料 · 统一授权闸门（/api/deliver 与 /api/deliver-preview 共用）
   ──────────────────────────────────────────────────────────────────────
   展示位的学历核验 / 任职佐证材料默认加锁；投递弹窗里的附加材料是同一批
   隐私文件，因此不能靠前端禁用复选框就算「上锁」——脚本可以直接 POST。
   这里把校验收敛到服务端唯一入口：任何附加材料被勾选时，请求必须携带
   一条「已批准、未过期、设备一致、资源匹配」的 verify_access_requests 记录。

   与展示位共用同一套申请 / 邮件审批 / 24 小时过期 / 设备绑定语义
   （functions/lib/secure-access.js），只是资源不同：
     company-material:*   批准「在本页查看离职证明」
     school-verify:*      批准「查看学历验证码」
     resume-material:delivery  批准「批量随邮件投递全部附加材料」
   查看权限不等于投递权限，两者互不代替。

   fail-closed：没绑定 D1、查不到记录、记录过期 / 被拒 / 换设备 / 资源不符、
   材料超出本次批量申请范围，一律拒绝，绝不静默降级成「只发 PDF」。
   ────────────────────────────────────────────────────────────────────── */

import { approvalState, DELIVERY_RESOURCE, parseResource } from './secure-access.js';

const ID_RE = /^[0-9a-f]{32}$/i;

/* 只要勾选了任一附加材料槽位，就需要授权；纯 PDF 简历投递不受影响 */
export function needsDeliveryGrant(d) {
  return !!(d && Array.isArray(d.certs) && d.certs.length);
}

/* 返回 {ok:true, id, expiresAt} 或 {ok:false, reason}。
   access = {id: 批准的申请 ID}；设备只认 X-Device-Id 请求头，
   与申请时写入 meta.deviceId 的值比对，避免把批准链接转发给别人用。 */
export async function checkDeliveryGrant(env, request, access, certs) {
  const id = String((access && access.id) || '').trim();
  const device = String((request && request.headers && request.headers.get('X-Device-Id')) || '').trim();
  if (!ID_RE.test(id)) return { ok: false, reason: 'missing_grant' };
  const db = env && env.DB;
  if (!db) return { ok: false, reason: 'grant_unavailable' };

  let row = null;
  try {
    row = await db.prepare(
      'SELECT status, school_id, approved_at, meta FROM verify_access_requests WHERE id = ?'
    ).bind(id).first();
  } catch (e) {
    return { ok: false, reason: 'grant_unavailable' };
  }
  if (!row) return { ok: false, reason: 'missing_grant' };
  if (parseResource(row.school_id, '') !== DELIVERY_RESOURCE) {
    return { ok: false, reason: 'wrong_resource' };
  }

  const state = approvalState(row, Date.now(), device);
  if (state.deviceMismatch) return { ok: false, reason: 'device_mismatch' };
  if (state.status === 'expired') return { ok: false, reason: 'expired' };
  if (state.status !== 'approved') return { ok: false, reason: 'not_approved' };

  /* 批量申请范围：审批记录里存了本次覆盖的槽位（服务端写入，不信任前端）。
     旧记录没有这个字段时按「全部槽位」处理，保持向后兼容。 */
  const asked = Array.isArray(certs) ? certs : [];
  let scope = null;
  try {
    const meta = JSON.parse(row.meta || '{}');
    if (Array.isArray(meta.deliveryScope) && meta.deliveryScope.length) scope = meta.deliveryScope;
  } catch (e) { /* 坏元数据按旧记录处理 */ }
  if (scope && asked.some((k) => scope.indexOf(k) < 0)) {
    return { ok: false, reason: 'out_of_scope' };
  }

  return { ok: true, id, expiresAt: state.expiresAt };
}

/* 统一错误码 + 面向访客的提示；具体拒绝原因只放服务端日志，不回前端 */
export function deliveryGrantError(reason) {
  const messages = {
    missing_grant: '附加材料默认加锁：请先在投递弹窗提交一次批量申请，本人批准后 24 小时内可随信投递。',
    not_approved: '附加材料的访问申请尚未通过或已被拒绝，请重新提交申请。',
    expired: '附加材料的授权已到期（批准后 24 小时），请重新提交申请。',
    device_mismatch: '该授权仅对申请时的设备有效，请在当前设备重新提交申请。',
    wrong_resource: '这份授权不是附加材料投递权限，请重新提交申请。',
    out_of_scope: '有材料不在本次批量申请范围内，请重新提交一次完整申请。',
    grant_unavailable: '权限服务暂不可用，附加材料本次无法投递；仅投递 PDF 简历请取消勾选全部附加材料。',
  };
  return {
    error: 'materials_locked',
    reason,
    message: messages[reason] || messages.missing_grant,
  };
}
