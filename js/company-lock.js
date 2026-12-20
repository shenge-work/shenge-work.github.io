/* ════════════════════════════════════════════════════════════════════
   js/company-lock.js · 公司档案页「发展前景锁」适配层（业务配置）
   ────────────────────────────────────────────────────────────────────
   与主页 js/skills-lock.js、简历 js/resume-lock.js 同一套机制：声明
   本页要锁哪些区域、用什么暗号、封条上写什么，锁的校验 / 渲染 / 解锁
   全部委托给 js/crypto-lock.js（底层通用能力）。

   本页一把锁：
   - outlook  发展前景（机会 / 风险判断，默认加锁）

   暗号：复用全局暗号「请你喝杯咖啡，聊聊 agent」，持通册暗号即可揭封，
   与主页 / 简历的其余封条一致，无需单独分发。

   挂锁时机：公司档案内容由 React 岛（CompanyPage）在 crypto-lock 之后
   异步水合渲染，核心库的 MutationObserver 会等 .cp-outlook 容器就绪后
   自动挂锁；?c= 切换是整页导航，刷新后重新上锁，无需清理旧实例。

   改暗号步骤见 js/skills-lock.js 顶部注释（SHA-256 哈希）。
   ════════════════════════════════════════════════════════════════════ */
(function () {
  'use strict';

  if (!window.CryptoLock) return;   /* 核心库未加载则静默跳过 */

  /* ── 全局暗号（开所有锁）──────────────────────────── */
  var GLOBAL_KEYS = [
    '58cbc07ba2d73e6be918dbdcc9b125183a5c840874b1ebf7feffbbc63872b66b' // 请你喝杯咖啡，聊聊 agent
  ];

  /* ── 发展前景锁定义 ────────────────────────────────── */
  var LOCKS = [
    {
      id: 'outlook',
      kicker: 'FILE // SEALED',
      bandKicker: 'SEALED',
      file: 'CP.OUTLOOK / 01',
      title: '发展前景 · 已封存',
      bandTitle: '发展前景',
      lead: '机会与风险的判断先收在卷里。暗号由我另行告知，想看的话可从站点联系方式找我要；持通册暗号揭封，本页其余封条也会一并开启。',
      bandLead: '暗号由我另行告知；通册暗号可一并揭封',
      placeholder: '填入暗号',
      bandPlaceholder: '暗号',
      statusName: '发展前景',
      stubText: '同上暗号 · 已封存',
      foot: '本次浏览内保持揭封，关掉页面会重新封好',
      localKeys: [],   /* 只吃全局暗号，不单独分发局部暗号 */
      findBox: function () {
        return document.querySelector('[data-crypto-lock="outlook"]');
      }
    }
  ];

  /* ══════════════ 通册暗号联动（适配层，不碰核心库）══════════════
     命中通册暗号时自动揭开本页其余封条；本页只有一把锁，联动逻辑保留
     以对齐其它适配层的语义（未来若在档案页新增锁即可直接复用）。 */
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
    return (sec && sec.querySelector('h4')) ||
           (sec && sec.querySelector('.cp-sec-title')) ||
           document.body;
  }

  document.addEventListener('crypto-lock:unlock', function (e) {
    var detail = e.detail || {};
    var hash = detail.hash || '', id = detail.id;
    if (!hash || GLOBAL_KEYS.indexOf(hash) < 0) return;
    if (seenHashes.indexOf(hash) >= 0) return;
    seenHashes.push(hash);
    var panelsBefore = document.querySelectorAll('.clk-panel').length;
    LOCKS.forEach(function (L) {
      if (L.id === id || window.CryptoLock.isUnlocked(L.id)) return;
      window.CryptoLock.unlock(L.id);              /* 不传 hash → 不递归 */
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
        insertNote(document.body,
          D.errUrlFail || '链接里的暗号没对上，封条还封着；拿到暗号后可以在这里揭封。');
      }
    }, 600);
  })();

  window.CryptoLock.ready({ globalKeys: GLOBAL_KEYS, locks: LOCKS });
})();
