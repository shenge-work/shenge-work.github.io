/* ════════════════════════════════════════════════════════════════════
   js/skills-lock.js · 主页「藏私锁」适配层（业务配置）
   ────────────────────────────────────────────────────────────────────
   这是 crypto-lock 核心库的一个业务适配层：只负责「声明本页要锁
   哪些板块、用什么暗号、封条上写什么」，锁的校验 / 渲染 / 解锁全部
   委托给 js/crypto-lock.js（底层通用能力）。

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

  /* ── 藏私锁定义 ──────────────────────────────────────────────
     文案字段逐卷配置（file/title/lead/bandTitle/bandLead/statusName…
     见 docs/lock-ux-spec.md §3.2 / §3.3）。哈希与 findBox 一行不动。 */
  var LOCKS = [
    {
      id: 'skills',
      kicker: 'FILE // SEALED',
      bandKicker: 'SEALED',
      file: 'SEC.04 / 01',
      title: '专业技能 · 已封存',
      bandTitle: '专业技能',
      lead: '这卷能力台账暂未公开。暗号由我另行告知，此页不留线索；想看的话，可从站点联系方式找我要。持通册暗号揭封，本页其余封条也会一并开启。',
      bandLead: '暗号由我另行告知；通册暗号可一并揭封',
      placeholder: '填入暗号',
      bandPlaceholder: '暗号',
      statusName: '专业技能',
      stubText: '同上暗号 · 已封存',
      foot: '本次浏览内保持揭封，关掉页面会重新封好',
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
      kicker: 'FILE // SEALED',
      bandKicker: 'SEALED',
      file: 'SEC.03 / 01',
      title: '最新工作经历 · 已封存',
      bandTitle: '最新经历',
      lead: '最近这一段先收在卷里。暗号由我另行告知，想看的话可从站点联系方式找我要；持通册暗号揭封，本页其余封条也会一并开启。',
      bandLead: '暗号由我另行告知；通册暗号可一并揭封',
      placeholder: '填入暗号',
      bandPlaceholder: '暗号',
      statusName: '最新工作经历',
      stubText: '同上暗号 · 已封存',
      foot: '本次浏览内保持揭封，关掉页面会重新封好',
      localKeys: [
        '8b46843cf753c62137f00590cab231d86db6b0a726c442ae074ea6d4887602e4' // 聊聊最近在忙什么
      ],
      findBox: function () {
        var list = document.getElementById('expList');
        /* 最新一条 = experience 数组第一条，即 #expList 里第一个 .exp-card */
        var card = list ? list.querySelector('.exp-card') : null;
        /* 叠纸视图（默认）下平铺列表是 hidden 的：封条改挂整堆纸（#expDeck 自带
           position:relative，.clk 是 inset:0 覆盖层），否则会封在一张看不见的卡上 */
        if (card && !card.offsetParent) {
          var deck = document.getElementById('expDeck');
          if (deck && deck.getClientRects().length) return deck;
        }
        return card;
      }
    },
    {
      /* 规划中（预告）的个人作品：档案库里所有 .work-upcoming 卡片共用这把锁 */
      id: 'upcoming',
      kicker: 'FILE // SEALED',
      bandKicker: 'SEALED',
      file: 'SEC.02 / 02',
      title: '规划中的作品 · 已封存',
      bandTitle: '筹备作品',
      lead: '这几张还是草图，先封着。暗号由我另行告知，想看的话可从站点联系方式找我要；持通册暗号揭封，本页其余封条也会一并开启。',
      bandLead: '还是草图，暗号由我另行告知；通册暗号可一并揭封',
      placeholder: '填入暗号',
      bandPlaceholder: '暗号',
      statusName: '规划中的作品',
      stubText: '同上暗号 · 已封存',
      foot: '本次浏览内保持揭封，关掉页面会重新封好',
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
      kicker: 'FILE // SEALED',
      bandKicker: 'SEALED',
      file: 'FP.09 / 01',
      title: '推荐的人 · 已封存',
      bandTitle: '推荐名单',
      lead: '这份名单涉及他人，先不摊开。暗号由我另行告知，想看的话可从站点联系方式找我要；持通册暗号揭封，本页其余封条也会一并开启。',
      bandLead: '名单涉及他人，暗号由我另行告知',
      placeholder: '填入暗号',
      bandPlaceholder: '暗号',
      statusName: '推荐的人',
      stubText: '同上暗号 · 已封存',
      foot: '本次浏览内保持揭封，关掉页面会重新封好',
      localKeys: [
        '6eb0298588819583783d493487de5cbeb306cd8f26fdedfe46693feea7027a7d' // 聊聊你推荐的人
      ],
      findBox: function () {
        return document.getElementById('peopleGrid');
      }
    }
  ];

  /* ══════════════ 通册暗号联动（适配层，不碰核心库）══════════════
     命中通册暗号时自动揭开本页其余封条；单卷暗号只揭对应一卷。 */
  var seenHashes = [];
  var D = window.CryptoLock._defaults || {};

  function toArr(raw) {
    if (!raw) return [];
    if (typeof raw.length === 'number') return Array.prototype.slice.call(raw);
    return [raw];
  }

  function insertNote(host, text) {
    var note = document.createElement('div');
    note.className = 'clk-note';
    note.setAttribute('role', 'status');
    note.setAttribute('tabindex', '-1');
    note.textContent = text;
    if (host.nextSibling && host.parentNode) host.parentNode.insertBefore(note, host.nextSibling);
    else host.appendChild(note);
    if (window.requestAnimationFrame) requestAnimationFrame(function () { note.classList.add('is-in'); });
    else note.classList.add('is-in');
    setTimeout(function () {
      note.classList.add('is-out');
      setTimeout(function () { if (note.parentNode) note.parentNode.removeChild(note); }, 200);
    }, 4000);
  }

  function noteHost(id) {
    var def = null;
    LOCKS.forEach(function (L) { if (L.id === id) def = L; });
    var box = def && def.findBox ? toArr(def.findBox())[0] : null;
    var sec = box && box.closest ? box.closest('section') : null;
    return (sec && sec.querySelector('.section-head')) ||
           (sec && sec.querySelector('h2')) ||
           document.querySelector('.section-head') || document.body;
  }

  /* 监听必须在 ready() 之前注册，才能覆盖 ?key= 直达时 boot() 的 emit */
  document.addEventListener('crypto-lock:unlock', function (e) {
    var detail = e.detail || {};
    var hash = detail.hash || '', id = detail.id;
    /* 单卷暗号 / 联动传播产生的空哈希事件直接返回 */
    if (!hash || GLOBAL_KEYS.indexOf(hash) < 0) return;
    /* 每个哈希只提示一次，兼容 ?key= 直达的多次 emit */
    if (seenHashes.indexOf(hash) >= 0) return;
    seenHashes.push(hash);
    /* N 只统计本次联动实际移除的封条面板数：部分锁（如 upcoming）当前页面
       可能无任何容器，unlock 后并没有可见封条被揭开，不应计入「其余 N 处」。
       unlockById 内 remove() 是同步的，故用 DOM 面板数差值即可精确计数。 */
    var panelsBefore = document.querySelectorAll('.clk-panel').length;
    LOCKS.forEach(function (L) {
      if (L.id === id || window.CryptoLock.isUnlocked(L.id)) return;
      window.CryptoLock.unlock(L.id);              /* 不传 hash → detail.hash === '' → 不递归 */
    });
    var n = panelsBefore - document.querySelectorAll('.clk-panel').length;
    if (n > 0) {
      insertNote(noteHost(id), (D.noteLinked || '已一并揭开本页其余 {n} 处封条').replace('{n}', n));
    }
  });

  /* ?key= 直达失败：一次性 status 提示，不抖动、不抢焦点、不回显参数值 */
  (function checkUrlKey() {
    var key = '';
    try {
      var qs = new URLSearchParams(location.search);
      key = qs.get('key') || qs.get('k') || '';
    } catch (_) {}
    if (!key) return;
    var opened = false;
    function onUnlock() {
      opened = true;
      document.removeEventListener('crypto-lock:unlock', onUnlock);
    }
    document.addEventListener('crypto-lock:unlock', onUnlock);
    setTimeout(function () {
      document.removeEventListener('crypto-lock:unlock', onUnlock);
      if (!opened) {
        insertNote(document.querySelector('.section-head') || document.body,
          D.errUrlFail || '链接里的暗号没对上，封条还封着；拿到暗号后可以在这里揭封。');
      }
    }, 600);
  })();

  window.CryptoLock.ready({ globalKeys: GLOBAL_KEYS, locks: LOCKS });
})();
