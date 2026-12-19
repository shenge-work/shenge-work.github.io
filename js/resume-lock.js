/* ════════════════════════════════════════════════════════════════════
   js/resume-lock.js · 简历页「藏私锁」适配层（业务配置）
   ────────────────────────────────────────────────────────────────────
   与主页 js/skills-lock.js 同一套机制：声明本页要锁哪些区域、用
   什么暗号、封条上写什么，锁的校验 / 渲染 / 解锁全部委托给
   js/crypto-lock.js。

   本页两把锁（都吃全局暗号，也可按人分局部暗号）：
   - exp-latest      最新一条工作经历（与主页藏私锁同一段经历）
   - resume-deliver  自动投递按钮（导出 PDF / 生成长图默认公开，不进锁）
     · 全站总开关见 js/lock-config.js：openAll=true 时只保留本锁与材料锁

   改暗号步骤见 js/skills-lock.js 顶部注释（SHA-256 哈希）。
   ════════════════════════════════════════════════════════════════════ */
(function () {
  'use strict';

  if (!window.CryptoLock) return;   /* 核心库未加载则静默跳过 */

  /* ── 全局暗号（开所有锁，含主页藏私锁与材料锁）───────────────── */
  var GLOBAL_KEYS = [
    '58cbc07ba2d73e6be918dbdcc9b125183a5c840874b1ebf7feffbbc63872b66b' // 请你喝杯咖啡，聊聊 agent
  ];

  /* ── 藏私锁定义 ──────────────────────────────────────────────
     文案字段逐卷配置（见 docs/lock-ux-spec.md §3.2 / §3.3）。
     exp-latest 复用主页同一套文案，仅 file 按页不同。哈希与 findBox 不动。 */
  var LOCKS = [
    {
      id: 'exp-latest',
      kicker: 'FILE // SEALED',
      bandKicker: 'SEALED',
      file: 'RSM.03 / 01',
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
        return document.querySelector('[data-lock-exp]');
      }
    },
    {
      id: 'resume-deliver',
      kicker: 'FILE // SEALED',
      bandKicker: 'SEALED',
      file: 'RSM.08 / 01',
      title: '自动投递 · 已封存',
      bandTitle: '自动投递',
      lead: '投递会带着简历 PDF 和材料直接发到对方邮箱，所以先收在卷里。暗号由我另行告知，想用可从站点联系方式找我要；持通册暗号揭封，本页其余封条也会一并开启。',
      bandLead: '邮件投递待揭封；暗号由我另行告知',
      placeholder: '填入暗号',
      bandPlaceholder: '暗号',
      statusName: '自动投递',
      stubText: '同上暗号 · 已封存',
      foot: '本次浏览内保持揭封，关掉页面会重新封好',
      localKeys: [
        '101a178bd832e7b6d0368a752b33f294d004d9797f437a9bc33451acee1fb1dc' // 最近在筹划什么新项目
      ],
      findBox: function () {
        return document.getElementById('resumeDeliver');
      }
    }
  ];

  /* ══════════════ 通册暗号联动（适配层，不碰核心库）══════════════ */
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

  document.addEventListener('crypto-lock:unlock', function (e) {
    var detail = e.detail || {};
    var hash = detail.hash || '', id = detail.id;
    if (!hash || GLOBAL_KEYS.indexOf(hash) < 0) return;
    if (seenHashes.indexOf(hash) >= 0) return;
    seenHashes.push(hash);
    /* N 只统计本次联动实际移除的封条面板数：部分锁当前页面可能无任何容器，
       unlock 后并没有可见封条被揭开，不应计入「其余 N 处」。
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

  /* ?key= 直达失败：一次性 status 提示 */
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
