/* ════════════════════════════════════════════════════════════════════
   js/crypto-lock.js · 底层通用「暗号加密锁」核心库（业务无关）
   ────────────────────────────────────────────────────────────────────
   把「加锁 → 输暗号 → 解锁」这一套通用能力抽成可复用的底层工具，
   供任何业务场景（藏私锁、离职证明、学历证明、投递附件…）调用。

   能力清单（全部业务无关）：
   - SHA-256 暗号哈希校验（口令只存哈希、不写明文）
   - 全局暗号（一把钥匙开所有锁）+ 局部暗号（每把锁专属，按人分发）
   - 解锁态存储（sessionStorage / localStorage 可配，默认 sessionStorage）
   - 锁芯面板 + 高斯模糊遮罩渲染（视觉统一，主题变量驱动）
   - URL ?key= 直达解锁（命中后自动清除 key，防二次转发）
   - 声明式挂载 [data-crypto-lock] + 编程式 API
   - 内容异步渲染时自动等待（MutationObserver）

   两种用法：
   ── 声明式 ─────────────────────────────────────────────
     <div data-crypto-lock="skills"
          data-clk-title="专业技能已上锁"
          data-clk-lead="输入暗号解锁查看。"></div>
     <script>CryptoLock.ready({ globalKeys: [HASH], locks: {...} })</script>

   ── 编程式 ─────────────────────────────────────────────
     CryptoLock.register({
       id: 'skills',
       title: '专业技能已上锁',
       lead: '…',
       localKeys: [HASH],
       findBox: function(){ return document.querySelector('.skills-grid'); },
       storage: 'session'              // 'session' | 'local'
     });

   安全边界（务必知悉）：这是纯前端锁，服务于「防同行随手翻、
   口口相传才开放」的礼貌门禁 + 仪式感，不是密码学保护——数据若
   明文存在于静态资源里，会看源码的人仍能绕过。口令只存哈希，
   避免暗号明文直接出现在源码里。
   ════════════════════════════════════════════════════════════════════ */
(function () {
  'use strict';

  var NS = 'crypto_lock_';           // 存储键前缀
  var KEY_PARAMS = ['key', 'k'];     // URL 直达参数名

  /* ── 工具 ────────────────────────────────────────────────── */
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function sha256Hex(text) {
    var data = new TextEncoder().encode(String(text).trim());
    if (window.crypto && window.crypto.subtle) {
      return crypto.subtle.digest('SHA-256', data).then(function (buf) {
        return Array.prototype.map.call(new Uint8Array(buf), function (b) {
          return ('0' + b.toString(16)).slice(-2);
        }).join('');
      });
    }
    /* 无 Web Crypto 时的极简兜底（仅用于老环境，不保证密码学强度） */
    return Promise.resolve(String(text).trim());
  }

  /* ── 全局暗号 + 锁注册表 ─────────────────────────────────── */
  var GLOBAL_KEYS = [];               // 全局暗号哈希（开所有锁）
  var registry = {};                  // id -> LockDef
  var instances = {};                 // id -> LockInstance

  /* ── 解锁态读写（可按锁指定 storage）────────────────────── */
  function storeKey(id) { return NS + id; }

  function readFlag(id) {
    try {
      var v = sessionStorage.getItem(storeKey(id));
      if (v === '1') return true;
      return localStorage.getItem(storeKey(id)) === '1';
    } catch (e) { return false; }
  }

  function writeFlag(id, storage) {
    try {
      if (storage === 'local') {
        localStorage.setItem(storeKey(id), '1');
        sessionStorage.removeItem(storeKey(id));
      } else {
        sessionStorage.setItem(storeKey(id), '1');
        localStorage.removeItem(storeKey(id));
      }
    } catch (e) {}
  }

  function clearFlag(id) {
    try {
      sessionStorage.removeItem(storeKey(id));
      localStorage.removeItem(storeKey(id));
    } catch (e) {}
  }

  function isUnlocked(id) { return readFlag(id); }

  /* 该暗号哈希能否开某把锁：全局通吃，或命中该锁局部暗号 */
  function canUnlock(lockDef, hash) {
    return GLOBAL_KEYS.indexOf(hash) >= 0 ||
      (lockDef.localKeys || []).indexOf(hash) >= 0;
  }

  /* ── URL ?key= 直达 ─────────────────────────────────────── */
  function readUrlKey() {
    try {
      var qs = new URLSearchParams(location.search);
      for (var i = 0; i < KEY_PARAMS.length; i++) {
        var v = qs.get(KEY_PARAMS[i]);
        if (v) return v;
      }
      return '';
    } catch (e) { return ''; }
  }

  function stripUrlKey() {
    try {
      var u = new URL(location.href);
      KEY_PARAMS.forEach(function (k) { u.searchParams.delete(k); });
      history.replaceState(null, '', u.pathname + u.search + u.hash);
    } catch (e) {}
  }

  /* ══════════════ 锁芯面板 DOM（视觉统一）══════════════ */
  function buildPanel(lockDef) {
    var wrap = document.createElement('div');
    wrap.className = 'clk';
    wrap.innerHTML =
      '<div class="clk-cover" aria-hidden="true"></div>' +
      '<div class="clk-panel" role="dialog" aria-label="' + esc(lockDef.title) + '">' +
        '<div class="clk-kicker">SECURE · LOCKED</div>' +
        '<div class="clk-title">' + esc(lockDef.title) + '</div>' +
        '<p class="clk-lead">' + esc(lockDef.lead) + '</p>' +
        '<form class="clk-form" novalidate>' +
          '<input class="clk-input" type="password" autocomplete="off" ' +
            'placeholder="请输入暗号" aria-label="暗号口令" spellcheck="false">' +
          '<button class="clk-btn" type="submit">解锁</button>' +
        '</form>' +
        '<p class="clk-err" role="alert" hidden>暗号不对，再试试。</p>' +
        '<p class="clk-foot">' + esc(lockDef.foot || '仅对当次会话有效 · 关闭本页即重新上锁') + '</p>' +
      '</div>';
    return wrap;
  }

  function shake(panel) {
    panel.classList.remove('is-shake');
    void panel.offsetWidth;
    panel.classList.add('is-shake');
  }

  /* findBox 可返回单个元素、元素数组或 NodeList；同一把锁可盖住多个容器 */
  function toBoxList(raw) {
    if (!raw) return [];
    if (typeof raw.length === 'number') return Array.prototype.slice.call(raw);
    return [raw];
  }

  /* ══════════════ 单个锁实例 ══════════════ */
  function LockInstance(lockDef) {
    this.lockDef = lockDef;
    this.panels = [];            /* { box, el } 每个被盖住的容器一份面板 */
  }

  LockInstance.prototype.apply = function () {
    var self = this;
    var boxes = toBoxList(this.lockDef.findBox()).filter(function (b) {
      return b && b.dataset.clk !== 'active';
    });
    if (!boxes.length) return this.panels.length > 0;  /* 内容未就绪或已挂锁 */
    boxes.forEach(function (box) {
      box.dataset.clk = 'active';
      var panel = buildPanel(self.lockDef);
      box.appendChild(panel);
      panel.querySelector('.clk-form').addEventListener('submit', function (e) {
        self._onSubmit(e, panel);
      });
      self.panels.push({ box: box, el: panel });
    });
    emit('lock', this.lockDef.id);
    return true;
  };

  LockInstance.prototype.remove = function () {
    this.panels.forEach(function (p) {
      if (p.el && p.el.parentNode) p.el.parentNode.removeChild(p.el);
      if (p.box && p.box.dataset.clk) delete p.box.dataset.clk;
    });
    this.panels = [];
  };

  LockInstance.prototype._onSubmit = function (e, panel) {
    e.preventDefault();
    var self = this;
    var input = panel.querySelector('.clk-input');
    var err = panel.querySelector('.clk-err');
    var btn = panel.querySelector('.clk-btn');
    var val = input.value || '';
    btn.disabled = true;
    sha256Hex(val).then(function (hash) {
      if (canUnlock(self.lockDef, hash)) {
        writeFlag(self.lockDef.id, self.lockDef.storage);
        self.remove();
        emit('unlock', self.lockDef.id, hash);   /* 携带命中的哈希，供适配层换取服务端凭证 */
        if (typeof self.lockDef.onUnlock === 'function') {
          try { self.lockDef.onUnlock(hash); } catch (e) {}
        }
      } else {
        err.hidden = false;
        shake(panel.querySelector('.clk-panel'));
        input.value = '';
        input.focus();
        btn.disabled = false;
      }
    });
  };

  /* ══════════════ 事件 ══════════════ */
  var listeners = {};
  function emit(evt, id, hash) {
    (listeners[evt] || []).forEach(function (cb) { try { cb(id, hash); } catch (e) {} });
    try {
      document.dispatchEvent(new CustomEvent('crypto-lock:' + evt, { detail: { id: id, hash: hash || '' } }));
    } catch (e) {}
  }

  /* ══════════════ 启动 / 重扫 ══════════════ */
  function ensureAllLocked() {
    Object.keys(registry).forEach(function (id) {
      if (isUnlocked(id)) return;                 /* 已解锁，跳过 */
      var inst = instances[id] || (instances[id] = new LockInstance(registry[id]));
      inst.apply();                               /* 内容未就绪时返回 false，等下次 */
    });
  }

  function unlockById(id, hash) {
    var def = registry[id];
    if (!def) return false;
    writeFlag(id, def.storage);
    var inst = instances[id];
    if (inst) inst.remove();
    emit('unlock', id, hash || '');
    if (typeof def.onUnlock === 'function') {
      try { def.onUnlock(hash || ''); } catch (e) {}
    }
    return true;
  }

  function boot() {
    var urlKey = readUrlKey();
    if (urlKey) {
      sha256Hex(urlKey).then(function (hash) {
        Object.keys(registry).forEach(function (id) {
          if (canUnlock(registry[id], hash)) unlockById(id, hash);
        });
        stripUrlKey();
        ensureAllLocked();
      });
      return;
    }
    ensureAllLocked();
  }

  /* 内容可能异步渲染（fetch 后写入 DOM），用 MutationObserver 等待 */
  var observer = null;
  function watch() {
    if (observer) return;
    observer = new MutationObserver(function () { ensureAllLocked(); });
    observer.observe(document.body, { childList: true, subtree: true });
    ensureAllLocked();
  }

  function normalizeLock(raw) {
    if (!raw || !raw.id) return null;
    var def = {
      id: String(raw.id),
      title: raw.title || '内容已上锁',
      lead: raw.lead || '这部分内容当前未公开，输入暗号口令解锁查看。',
      foot: raw.foot || '',
      localKeys: (raw.localKeys || []).map(function (k) { return String(k); }),
      storage: raw.storage === 'local' ? 'local' : 'session',
      findBox: (typeof raw.findBox === 'function')
        ? raw.findBox
        : function () { return document.querySelector('[data-crypto-lock="' + raw.id + '"]'); },
      onUnlock: (typeof raw.onUnlock === 'function') ? raw.onUnlock : null
    };
    return def;
  }

  /* ══════════════ 对外 API ══════════════ */
  window.CryptoLock = {
    /* 一次性配置：全局暗号 + 所有锁定义，随后自动启动。
       globalKeys：全局暗号 SHA-256 哈希数组（开所有锁）
       locks：锁定义数组（见 normalizeLock） */
    ready: function (opts) {
      opts = opts || {};
      if (opts.globalKeys) {
        GLOBAL_KEYS = opts.globalKeys.map(function (k) { return String(k); });
      }
      if (opts.locks) {
        (opts.locks || []).forEach(function (raw) {
          var def = normalizeLock(raw);
          if (def) registry[def.id] = def;
        });
      }
      boot();
      watch();
      return window.CryptoLock;
    },

    /* 注册单把锁（可在 ready 之后动态追加） */
    register: function (raw) {
      var def = normalizeLock(raw);
      if (!def) return false;
      registry[def.id] = def;
      ensureAllLocked();
      return true;
    },

    /* 编程式解锁某把锁（需先 register） */
    unlock: unlockById,

    /* 编程式重新上锁 */
    lock: function (id) {
      clearFlag(id);
      var inst = instances[id];
      if (inst) { inst.remove(); instances[id] = null; }
      ensureAllLocked();
      emit('lock', id);
      return true;
    },

    /* 查询是否已解锁 */
    isUnlocked: isUnlocked,

    /* 判断某个明文暗号能否开某把锁（供业务自测 / 联动） */
    testKey: function (id, plain) {
      var def = registry[id];
      if (!def) return Promise.resolve(false);
      return sha256Hex(plain).then(function (hash) { return canUnlock(def, hash); });
    },

    /* 事件订阅：'unlock' | 'lock' */
    on: function (evt, cb) {
      if (typeof cb !== 'function') return;
      (listeners[evt] = listeners[evt] || []).push(cb);
    },

    /* 供业务页自定义锁芯视觉时的哈希工具 */
    hash: sha256Hex
  };
})();
