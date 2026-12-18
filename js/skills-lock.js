/* ════════════════════════════════════════════════════════════════════
   js/skills-lock.js · 「藏私锁」通用多锁模块
   ────────────────────────────────────────────────────────────────────
   目的：主页某些敏感板块（专业技能、最新一条工作经历等）平时以
        高斯模糊 + 加密噪点遮住真实内容，只有输入正确暗号才揭示。

   锁的层级（两层暗号，都能解锁）：
   - 全局暗号（GLOBAL_KEYS）：一把钥匙开所有锁。
   - 局部暗号（LOCKS[].localKeys）：只开对应的那一把锁，便于按人分发。

   设计取舍（务必知悉）：
   - 本站是纯静态站点，数据在 data/site-data.json 里是明文公开的，
     会看源码的同行仍能绕过这层锁。它是一道「礼貌门禁 + 仪式感」，
     服务于「防同行随手翻、口口相传才开放」的场景，而非密码学保护。
   - 口令只存 SHA-256 哈希、不写明文；解锁态只存 sessionStorage
     （关标签页即失效），符合「只当次给看」的藏私诉求。
   - 多个暗号可并存（给不同人不同暗号、可单独废弃）。

   改暗号步骤：
   1. node -e "console.log(require('crypto').createHash('sha256').update('你的新暗号').digest('hex'))"
   2. 把输出的 64 位哈希追加（或替换）进对应数组。
   ════════════════════════════════════════════════════════════════════ */
(function () {
  'use strict';

  /* ── 全局暗号（开所有锁）────────────────────────────────────────── */
  var GLOBAL_KEYS = [
    '58cbc07ba2d73e6be918dbdcc9b125183a5c840874b1ebf7feffbbc63872b66b' // 请你喝杯咖啡，聊聊 agent
  ];

  /* ── 锁资源配置 ────────────────────────────────────────────────────
     id        资源名（sessionStorage 键后缀 + URL key 后缀）
     title     锁芯面板标题
     lead      说明文案
     localKeys 局部暗号（只开这把锁）
     findBox() 返回要盖住的 DOM 容器（找不到返回 null，会轮询等待渲染） */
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
    }
  ];

  var STORE_PREFIX = 'skills_lock_'; // sessionStorage 键前缀

  /* ── 依赖工具 ── */
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  /* ── SHA-256（Web Crypto）── */
  function sha256Hex(text) {
    var data = new TextEncoder().encode(String(text).trim());
    if (window.crypto && crypto.subtle) {
      return crypto.subtle.digest('SHA-256', data).then(function (buf) {
        return Array.prototype.map.call(new Uint8Array(buf), function (b) {
          return ('0' + b.toString(16)).slice(-2);
        }).join('');
      });
    }
    return Promise.resolve(String(text).trim());
  }

  /* 该暗号能否解锁某个锁：全局暗号通吃，或命中该锁的局部暗号 */
  function canUnlock(lock, hash) {
    return GLOBAL_KEYS.indexOf(hash) >= 0 || (lock.localKeys || []).indexOf(hash) >= 0;
  }

  /* ── 解锁态读写（sessionStorage，只当次有效，按锁分开存）── */
  function storeKey(id) { return STORE_PREFIX + id; }
  function isUnlocked(id) {
    try { return sessionStorage.getItem(storeKey(id)) === '1'; } catch (e) { return false; }
  }
  function setUnlocked(id) {
    try { sessionStorage.setItem(storeKey(id), '1'); } catch (e) {}
  }

  /* ── 从 URL ?key= 直达解锁（全局暗号或任意局部暗号）── */
  function readUrlKey() {
    try {
      var qs = new URLSearchParams(location.search);
      return qs.get('key') || qs.get('k') || '';
    } catch (e) { return ''; }
  }

  /* ══════════════ 锁芯面板 DOM ══════════════ */
  function buildLockPanel(lock) {
    var wrap = document.createElement('div');
    wrap.className = 'sklock';
    wrap.innerHTML =
      '<div class="sklock-cover" aria-hidden="true"></div>' +
      '<div class="sklock-panel" role="dialog" aria-label="' + esc(lock.title) + '">' +
        '<div class="sklock-kicker">SECURE · LOCKED</div>' +
        '<div class="sklock-title">' + esc(lock.title) + '</div>' +
        '<p class="sklock-lead">' + esc(lock.lead) + '</p>' +
        '<form class="sklock-form" novalidate>' +
          '<input class="sklock-input" type="password" autocomplete="off" ' +
            'placeholder="请输入暗号" aria-label="暗号口令" spellcheck="false">' +
          '<button class="sklock-btn" type="submit">解锁</button>' +
        '</form>' +
        '<p class="sklock-err" role="alert" hidden>暗号不对，再试试。</p>' +
        '<p class="sklock-foot">仅对当次会话有效 · 关闭本页即重新上锁</p>' +
      '</div>';
    return wrap;
  }

  function shake(panel) {
    panel.classList.remove('is-shake');
    void panel.offsetWidth;
    panel.classList.add('is-shake');
  }

  /* ══════════════ 单个锁实例 ══════════════ */
  function LockInstance(lock) {
    this.lock = lock;
    this.panelEl = null;
    this.box = null;
  }

  LockInstance.prototype.apply = function () {
    var box = this.lock.findBox();
    if (!box) return false;               /* 内容还没渲染出来，稍后重试 */
    if (box.dataset.sklock === 'active') return true; /* 已挂锁 */
    box.dataset.sklock = 'active';
    this.box = box;
    this.panelEl = buildLockPanel(this.lock);
    box.appendChild(this.panelEl);
    var self = this;
    this.panelEl.querySelector('.sklock-form').addEventListener('submit', function (e) {
      self._onSubmit(e);
    });
    return true;
  };

  LockInstance.prototype.remove = function () {
    if (this.panelEl && this.panelEl.parentNode) this.panelEl.parentNode.removeChild(this.panelEl);
    this.panelEl = null;
    if (this.box && this.box.dataset.sklock) delete this.box.dataset.sklock;
    this.box = null;
  };

  LockInstance.prototype._onSubmit = function (e) {
    e.preventDefault();
    var self = this;
    var input = this.panelEl.querySelector('.sklock-input');
    var err = this.panelEl.querySelector('.sklock-err');
    var btn = this.panelEl.querySelector('.sklock-btn');
    var val = input.value || '';
    btn.disabled = true;
    sha256Hex(val).then(function (hash) {
      if (canUnlock(self.lock, hash)) {
        setUnlocked(self.lock.id);
        self.remove();
        /* 解锁后若该锁的容器需要恢复入场动画（如 reveal），交给浏览器自然呈现 */
      } else {
        err.hidden = false;
        shake(self.panelEl.querySelector('.sklock-panel'));
        input.value = '';
        input.focus();
        btn.disabled = false;
      }
    });
  };

  /* ══════════════ 启动 ══════════════ */
  var instances = {};

  function ensureAllLocked() {
    LOCKS.forEach(function (lock) {
      if (isUnlocked(lock.id)) return;   /* 已解锁，跳过 */
      var inst = instances[lock.id] || (instances[lock.id] = new LockInstance(lock));
      inst.apply();                       /* 内容未就绪时 apply 返回 false，等待下次 */
    });
  }

  function boot() {
    /* ?key= 直达：命中全局或任一局部暗号 → 解锁对应锁并清除 URL key */
    var urlKey = readUrlKey();
    if (urlKey) {
      sha256Hex(urlKey).then(function (hash) {
        LOCKS.forEach(function (lock) {
          if (canUnlock(lock, hash)) {
            setUnlocked(lock.id);
            var inst = instances[lock.id];
            if (inst) inst.remove();
          }
        });
        try {
          var u = new URL(location.href);
          u.searchParams.delete('key');
          u.searchParams.delete('k');
          history.replaceState(null, '', u.pathname + u.search + u.hash);
        } catch (err) {}
        ensureAllLocked();
      });
      return;
    }

    ensureAllLocked();
  }

  /* 内容可能是异步渲染的（main.js fetch 后写入），用 MutationObserver
     等待 #expList 等内容就绪后再挂锁；技能板块的 .skills-grid 是静态的，
     首次即可命中。 */
  function watch() {
    var target = document.getElementById('expList') || document.body;
    var mo = new MutationObserver(function () {
      ensureAllLocked();
    });
    mo.observe(target, { childList: true, subtree: true });
    /* 首屏先跑一次 */
    ensureAllLocked();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', watch);
  } else {
    watch();
  }
})();
