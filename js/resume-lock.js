/* ════════════════════════════════════════════════════════════════════
   js/resume-lock.js · 简历页「藏私锁」适配层（业务配置）
   ────────────────────────────────────────────────────────────────────
   与主页 js/skills-lock.js 同一套机制：声明本页要锁哪些区域、用
   什么暗号，锁的校验 / 渲染 / 解锁全部委托给 js/crypto-lock.js。

   本页两把锁（都吃全局暗号，也可按人分局部暗号）：
   - exp-latest      最新一条工作经历（与主页藏私锁同一段经历）
   - resume-actions  保存/导出 PDF · 生成长图 · 自动投递（三合一操作区）

   改暗号步骤见 js/skills-lock.js 顶部注释（SHA-256 哈希）。
   ════════════════════════════════════════════════════════════════════ */
(function () {
  'use strict';

  if (!window.CryptoLock) return;   /* 核心库未加载则静默跳过 */

  /* ── 全局暗号（开所有锁，含主页藏私锁与材料锁）───────────────── */
  var GLOBAL_KEYS = [
    '58cbc07ba2d73e6be918dbdcc9b125183a5c840874b1ebf7feffbbc63872b66b' // 请你喝杯咖啡，聊聊 agent
  ];

  /* ── 藏私锁定义 ────────────────────────────────────────────── */
  var LOCKS = [
    {
      id: 'exp-latest',
      title: '最新工作经历已上锁',
      lead: '这段经历当前未公开，输入暗号口令解锁查看。',
      localKeys: [
        '8b46843cf753c62137f00590cab231d86db6b0a726c442ae074ea6d4887602e4' // 聊聊最近在忙什么
      ],
      findBox: function () {
        return document.querySelector('[data-lock-exp]');
      }
    },
    {
      id: 'resume-actions',
      title: '简历操作已上锁',
      lead: '保存/导出、生成长图、自动投递需输入暗号解锁后使用。',
      localKeys: [
        '101a178bd832e7b6d0368a752b33f294d004d9797f437a9bc33451acee1fb1dc' // 最近在筹划什么新项目
      ],
      findBox: function () {
        return document.getElementById('resumeActions');
      }
    }
  ];

  window.CryptoLock.ready({ globalKeys: GLOBAL_KEYS, locks: LOCKS });
})();
