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
        /* 叠纸视图（默认）下平铺列表是 hidden 的：封条改挂整块纸堆区（#expDeckWrap
           自带定位上下文，.clk 是 inset:0 覆盖层）。只挂左侧纸堆（#expDeck）不够：
           右边 #expPanels 默认就摊开最新那一段的正文，封着纸堆等于没封内容。 */
        if (card && !card.offsetParent) {
          var wrap = document.getElementById('expDeckWrap');
          if (wrap && wrap.getClientRects().length) return wrap;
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
    },
    {
      /* 联系方式区块底部的简历下载入口（「查看简历 / 在线预览」两个按钮）：
         入口文案运行时由 main.js 渲染，MutationObserver 等内容就绪后自动挂锁。
         头版那颗「简历」按钮不单独挂封条（44px 高塞不下 band），由本文件的
         resumeEntryChrome 在锁定期间收起、揭封后恢复，入口统一走这一把锁。 */
      id: 'resume-entry',
      kicker: 'FILE // SEALED',
      bandKicker: 'SEALED',
      file: 'SEC.06 / 02',
      title: '简历入口 · 已封存',
      bandTitle: '简历入口',
      lead: '简历下载入口先收在卷里。暗号由我另行告知，此页不留线索；想看的话，可从站点联系方式找我要。持通册暗号揭封，本页其余封条也会一并开启。',
      bandLead: '暗号由我另行告知；通册暗号可一并揭封',
      placeholder: '填入暗号',
      bandPlaceholder: '暗号',
      statusName: '简历入口',
      stubText: '同上暗号 · 已封存',
      foot: '本次浏览内保持揭封，关掉页面会重新封好',
      localKeys: [
        '72d99ab9aa8ac5cd1c37f9dc1bdbf1e5c4d3b79323272ea00fa6aee1ccfe275d' // 给我一份简历
      ],
      findBox: function () {
        return document.getElementById('resumeCta');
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

  /* 叠纸视图的封条宿主：#expDeckWrap 是 grid 容器，本身没有定位上下文，
     而 .clk 是 inset:0 的绝对定位覆盖层，必须给它 position:relative。
     同时切换「叠纸 / 平铺」时封条要跟着换容器：视图切换只改 hidden 与 class，
     不产生 childList 变化，核心库的 MutationObserver 收不到，手动重扫一遍。 */
  (function expDeckSealHost() {
    var style = document.createElement('style');
    style.id = 'exp-deck-seal-host';
    style.textContent = '.exp-deck-wrap{position:relative}';
    (document.head || document.documentElement).appendChild(style);

    var sw = document.getElementById('expViewSwitch');
    if (!sw || !sw.addEventListener) return;
    sw.addEventListener('click', function (e) {
      var btn = e.target && e.target.closest ? e.target.closest('[data-exp-view]') : null;
      if (!btn) return;
      setTimeout(function () {
        if (window.CryptoLock.isUnlocked('exp-latest')) return;
        window.CryptoLock.lock('exp-latest');        /* 清标记后重扫：封条挂到当前可见容器上 */
      }, 80);
    });
  })();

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

  /* ══════════════ 简历入口随锁收放（适配层，不碰核心库）══════════════
     头版那颗「简历」按钮只有 44px 高，塞不下封条：锁定期间直接收起，
     揭封（含局部暗号 / ?key= 直达）后恢复，入口统一由 #resumeCta 那把锁把守。
     另外 #resumeCta 内容区本身只有 72px 高，会让封条降级成 xs 横条：
     锁定态把容器撑到 md 卡片高度，窄屏（≤640px）仍按 sm 横条出，不改。 */
  (function resumeEntryChrome() {
    var ID = 'resume-entry';
    var style = document.createElement('style');
    style.id = 'resume-entry-chrome';
    style.textContent =
      'html.is-resume-sealed #heroCta a[href$="resume.html"]{display:none!important}' +
      '#resumeCta:has(> .clk){min-height:352px}' +
      '@media (max-width:640px){#resumeCta:has(> .clk){min-height:0}}';
    (document.head || document.documentElement).appendChild(style);

    function sealed() {
      return !(window.CryptoLock.isOpenByConfig(ID) || window.CryptoLock.isUnlocked(ID));
    }
    function sync() {
      var root = document.documentElement;
      if (sealed()) root.classList.add('is-resume-sealed');
      else root.classList.remove('is-resume-sealed');
    }
    function onEvent(e) {
      if ((e.detail || {}).id === ID) sync();
    }
    document.addEventListener('crypto-lock:lock', onEvent);
    document.addEventListener('crypto-lock:unlock', onEvent);
    /* 初始态：配置已放开 / 本次浏览已揭封都不收按钮 */
    sync();
  })();

  window.CryptoLock.ready({ globalKeys: GLOBAL_KEYS, locks: LOCKS });
})();
