/* ════════════════════════════════════════════════════════════════════
   js/lock-config.js · 全站暗号锁「总开关」（业务配置 · 随时可关回）
   ────────────────────────────────────────────────────────────────────
   只做一件事：给 js/crypto-lock.js 一份全局免密配置。
   加载顺序必须在 crypto-lock.js / skills-lock.js / resume-lock.js 之前，
   见 index.html / projects.html / templates/resume.template.html 的 <script>。

   配置项：
   - openAll    true  = 全站直接展示（keepLocked 白名单除外）
                false = 恢复原样，各卷按暗号揭封（默认行为）
   - keepLocked openAll=true 时仍然用暗号锁住的白名单，写法：
                  · 精确 id：'resume-deliver'
                  · 前缀：  'material:'（注册 id 形如 material:company-material:xxx）
   - openIds    只在 openAll=false 时生效：单独放开某几把锁

   当前站点在用的锁 id 速查：
     skills         专业技能（主页）
     exp-latest     最新工作经历（主页 / 简历页）
     upcoming       规划中作品（主页档案库 / projects.html）
     people         推荐的人（主页页脚）
     resume-entry   简历入口（主页联系方式区块；头版「简历」按钮同步收起）
     resume-deliver 自动投递（简历页）
     material:*     证明材料（公司档案 / 简历附加材料）

   免密打开**不写** sessionStorage / localStorage 的解锁标记，
   所以把 openAll 改回 false、刷新页面就立刻恢复上锁，无需清缓存。
   运行期临时切换：控制台执行 CryptoLock.setOpenAll(false) / (true)，
   立即上锁 / 免密（只影响当前页面，不落盘）。
   ════════════════════════════════════════════════════════════════════ */
window.LOCK_CONFIG = {
  /* 总开关：true = 暂时全部公开；false = 恢复暗号锁 */
  openAll: false,

  /* 白名单：openAll=true 时依然用暗号锁住的隐私内容 */
  keepLocked: [
    'resume-deliver',   // 简历页「自动投递」（会带简历 PDF 与材料发邮件）
    'resume-actions',   // 旧 id（三合一操作区时代），保留兼容
    'material:'         // 证明材料：公司档案佐证 / 简历附加材料
  ],

  /* 反选：openAll=false 时想单独放开的锁 id（一般留空） */
  openIds: []
};
