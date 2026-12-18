/* ════════════════════════════════════════════════════════════════════
   js/skills-lock.js · 主页「藏私锁」适配层（业务配置）
   ────────────────────────────────────────────────────────────────────
   这是 crypto-lock 核心库的一个业务适配层：只负责「声明本页要锁
   哪些板块、用什么暗号」，锁的校验 / 渲染 / 解锁全部委托给
   js/crypto-lock.js（底层通用能力）。

   锁的层级（两层暗号，都能解锁）：
   - 全局暗号（GLOBAL_KEYS）：一把钥匙开所有锁。
   - 局部暗号（LOCKS[].localKeys）：只开对应的那一把锁，便于按人分发。

   改暗号步骤：
   1. node -e "console.log(require('crypto').createHash('sha256').update('你的新暗号').digest('hex'))"
   2. 把输出的 64 位哈希追加（或替换）进对应数组。
   ════════════════════════════════════════════════════════════════════ */
(function () {
  'use strict';

  if (!window.CryptoLock) return;   /* 核心库未加载则静默跳过 */

  /* ── 全局暗号（开所有锁，含材料锁）──────────────────────────── */
  var GLOBAL_KEYS = [
    '58cbc07ba2d73e6be918dbdcc9b125183a5c840874b1ebf7feffbbc63872b66b' // 请你喝杯咖啡，聊聊 agent
  ];

  /* ── 藏私锁定义 ────────────────────────────────────────────── */
  var LOCKS = [
    {
      id: 'skills',
      title: '专业技能已上锁',
      lead: '这部分内容当前未公开，输入暗号口令解锁查看。',
      localKeys: [
        'da8054204299ae4c7e9358bae425180af57d4d0f71e2a2e1ed16aa56a0e0222d', // 请你喝杯咖啡，聊聊 agent 编排
        'b49092b82e33d8dc3d4b7aeb6eedeb119d7f1e770238d2d6a884f821d131c720'  // 请你喝杯咖啡，聊聊向量检索
      ],
      findBox: function () {
        var sec = document.getElementById('skills');
        return sec ? sec.querySelector('.skills-grid') : null;
      }
    },
    {
      id: 'exp-latest',
      title: '最新工作经历已上锁',
      lead: '这段经历当前未公开，输入暗号口令解锁查看。',
      localKeys: [
        '8b46843cf753c62137f00590cab231d86db6b0a726c442ae074ea6d4887602e4' // 聊聊最近在忙什么
      ],
      findBox: function () {
        var list = document.getElementById('expList');
        /* 最新一条 = experience 数组第一条，即 #expList 里第一个 .exp-card */
        return list ? list.querySelector('.exp-card') : null;
      }
    },
    {
      /* 规划中（预告）的个人作品：档案库里所有 .work-upcoming 卡片共用这把锁 */
      id: 'upcoming',
      title: '规划中的作品已上锁',
      lead: '这些筹划中的项目暂未公开，输入暗号口令解锁查看。',
      localKeys: [
        '101a178bd832e7b6d0368a752b33f294d004d9797f437a9bc33451acee1fb1dc' // 最近在筹划什么新项目
      ],
      findBox: function () {
        return document.querySelectorAll('.work-upcoming');
      }
    },
    {
      /* 页脚「推荐的人」整块上锁：名单数据运行时填充，MutationObserver 会等
         内容渲染后自动挂锁；解锁后展示推荐名单。 */
      id: 'people',
      title: '推荐的人已上锁',
      lead: '这份推荐名单当前未公开，输入暗号口令解锁查看。',
      localKeys: [
        '6eb0298588819583783d493487de5cbeb306cd8f26fdedfe46693feea7027a7d' // 聊聊你推荐的人
      ],
      findBox: function () {
        return document.getElementById('peopleGrid');
      }
    }
  ];

  window.CryptoLock.ready({ globalKeys: GLOBAL_KEYS, locks: LOCKS });
})();
