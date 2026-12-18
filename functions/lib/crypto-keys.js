/* ──────────────────────────────────────────────────────────────────────
   暗号加密 · 服务端口令白名单（SHA-256 哈希，不存明文）
   ──────────────────────────────────────────────────────────────────────
   与前端 js/crypto-lock.js 的暗号体系对齐。服务端只存哈希，用于
   /api/crypto-unlock 校验「访客输入的暗号」是否命中某个资源的授权口令。

   层级（与前端一致）：
   - GLOBAL_KEYS：全局暗号，开所有资源。
   - LOCAL_BY_TYPE：按资源类型（resource 的 `type:` 前缀）配置的局部暗号，
     只开对应类型的资源；同一类材料共用一组局部暗号，便于按人分发。

   改暗号步骤（前后端同步）：
   1. node -e "console.log(require('crypto').createHash('sha256').update('新暗号').digest('hex'))"
   2. 把哈希同步进这里 + 前端 js/skills-lock.js（或其它适配层）。
   ═───────────────────────────────────────────────────────────────────── */

/* 资源 id 与前端 crypto-lock 的锁 id 对齐 */
export const RESOURCE_KEYS = Object.freeze({
  /* 全局暗号（开所有资源） */
  GLOBAL: [
    '58cbc07ba2d73e6be918dbdcc9b125183a5c840874b1ebf7feffbbc63872b66b', // 请你喝杯咖啡，聊聊 agent
  ],
});

/* 按资源类型前缀分组的局部暗号（只开对应类型）。
   键为 resource 的 `type:` 前缀（见 functions/lib/secure-access.js RESOURCE_TYPES）；
   材料类资源共用同一组局部暗号「看看我的证明材料」。 */
export const LOCAL_BY_TYPE = Object.freeze({
  'company-material': [ // 任职佐证材料
    '2c458ddba735d107dd682c014e9c35ab805a54c05993ebf5b37704d356330636', // 看看我的证明材料
  ],
  'resume-material': [ // 附加材料投递权限
    '2c458ddba735d107dd682c014e9c35ab805a54c05993ebf5b37704d356330636', // 看看我的证明材料
  ],
  'school-verify': [ // 学历核验
    '2c458ddba735d107dd682c014e9c35ab805a54c05993ebf5b37704d356330636', // 看看我的证明材料
  ],
});

/* 判断某明文暗号的哈希能否开某资源：全局通吃，或命中该资源类型的局部暗号 */
export function canUnlock(resource, hash) {
  const h = String(hash || '').trim().toLowerCase();
  if (!h) return false;
  if (RESOURCE_KEYS.GLOBAL.indexOf(h) >= 0) return true;
  const type = String(resource || '').split(':')[0];
  const locals = LOCAL_BY_TYPE[type] || [];
  return locals.indexOf(h) >= 0;
}
