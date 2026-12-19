/* ════════════════════════════════════════════════════════════════════
   js/crypto-lock.js · 底层通用「暗号加密锁」核心库（业务无关）
   ────────────────────────────────────────────────────────────────────
   把「加锁 → 输暗号 → 解锁」这一套通用能力抽成可复用的底层工具，
   供任何业务场景（藏私锁、离职证明、学历证明、投递附件…）调用。

   能力清单（全部业务无关）：
   - SHA-256 暗号哈希校验（口令只存哈希、不写明文）
   - 全局暗号（一把钥匙开所有锁）+ 局部暗号（每把锁专属，按人分发）
   - 解锁态存储（sessionStorage / localStorage 可配，默认 sessionStorage）
   - 档案封条渲染（印章 + 卷宗编号 + 揭封栏，主题变量驱动，四档尺寸）
   - URL ?key= 直达解锁（命中后自动清除 key，防二次转发）
   - 声明式挂载 [data-crypto-lock] + 编程式 API
   - 内容异步渲染时自动等待（MutationObserver）
   - 全站免密开关（js/lock-config.js：openAll / keepLocked / openIds，
     只跳过封条渲染、不写解锁标记，关回开关刷新即恢复上锁）

   两种用法：
   ── 声明式 ─────────────────────────────────────────────
     <div data-crypto-lock="skills"
          data-clk-title="专业技能 · 已封存"
          data-clk-lead="…"></div>
     <script>CryptoLock.ready({ globalKeys: [HASH], locks: {...} })</script>

   ── 编程式 ─────────────────────────────────────────────
     CryptoLock.register({
       id: 'skills', title: '专业技能 · 已封存', lead: '…',
       localKeys: [HASH],
       findBox: function(){ return document.querySelector('.skills-grid'); },
       storage: 'session'              // 'session' | 'local'
     });

   安全边界（务必知悉）：这是纯前端锁，服务于「防同行随手翻、
   口口相传才开放」的礼貌门禁 + 仪式感，不是密码学保护——数据若
   明文存在于静态资源里，会看源码的人仍能绕过。口令只存哈希，
   避免暗号明文直接出现在源码里。

   视觉 / 体验规范：docs/lock-visual-spec.md、docs/lock-ux-spec.md。
   本文件的「锁机制」（哈希 / 注册表 / 存储 / 直达 / 事件）保持原样，
   仅重构 buildPanel() 渲染层与 _onSubmit() 状态机。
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
    /* 无 Web Crypto 时的极简兜底（仅用于老环境，不保证密码学强度）。
       注意：注册表里存的是 SHA-256 哈希，退化后所有暗号必然对不上；
       渲染层探测到无 subtle 时会禁用表单并给出明确文案，不做假校验。 */
    return Promise.resolve(String(text).trim());
  }

  /* Web Crypto 可用性探测（H7）：file:// / 非安全上下文也会缺 subtle */
  var HAS_SUBTLE = !!(window.crypto && window.crypto.subtle);

  /* ── 全局暗号 + 锁注册表 ─────────────────────────────────── */
  var GLOBAL_KEYS = [];               // 全局暗号哈希（开所有锁）
  var registry = {};                  // id -> LockDef
  var instances = {};                 // id -> LockInstance

  /* ── 全站免密开关（js/lock-config.js → window.LOCK_CONFIG）───────
     只作用于「要不要盖封条」这一层：命中免密的锁不挂面板、不写解锁标记，
     把开关关回去刷新页面即恢复上锁。keepLocked 优先级最高（隐私内容永远走暗号）。 */
  function lockConfig() {
    var c = window.LOCK_CONFIG;
    return (c && typeof c === 'object') ? c : {};
  }

  function matchId(id, list) {
    if (!list || typeof list.length !== 'number') return false;
    for (var i = 0; i < list.length; i++) {
      var p = String(list[i] || '');
      if (!p) continue;
      if (p === id) return true;
      /* 'material:' 这类以冒号结尾的项按前缀匹配，覆盖一组注册 id */
      if (p.charAt(p.length - 1) === ':' && id.indexOf(p) === 0) return true;
    }
    return false;
  }

  /* 该锁是否由配置直接放开（不校验暗号） */
  function openByConfig(id) {
    var c = lockConfig();
    if (matchId(id, c.keepLocked)) return false;
    if (c.openAll) return true;
    return matchId(id, c.openIds);
  }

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

  /* ══════════════ 文案默认值（UX 规范 §3.1 / §5.3 / §8）══════════════ */
  var DEFAULTS = {
    title: '内容 · 已封存',
    lead: '这卷内容暂未公开。暗号由我另行告知，想看的话可从站点联系方式找我要。',
    kicker: 'FILE // SEALED',
    bandKicker: 'SEALED',
    stamp: '密',
    placeholder: '填入暗号',
    bandPlaceholder: '暗号',
    btnLabel: '揭封查看',
    verifyingLabel: '核验中…',
    bandBtnLabel: '揭封',
    bandBtnSr: '查看本卷内容',         // band 按钮 sr-only 补充
    stubText: '同上暗号 · 已封存',
    stubSr: '，回车或点击前往第一张可揭封的封条',
    labelSuffix: '的暗号',             // 可访问名 = bandTitle + 后缀
    footSession: '本次浏览内保持揭封，关掉页面会重新封好',
    footLocal: '已记在这台设备上，下次来仍保持揭封',
    bandLead: '暗号由我另行告知；通册暗号可一并揭封',

    /* 错误文案表（card 长版 / band 短版） */
    errEmpty: '先填暗号，再揭封。',
    errEmptyShort: '先填暗号',
    errReject: '暗号没对上，再核一下。',
    errRejectShort: '没对上，再核一下',
    errRepeated: '还是没对上；要不先找我拿暗号，不用反复试。',
    errRepeatedShort: '先找我拿暗号',
    errUrlFail: '链接里的暗号没对上，封条还封着；拿到暗号后可以在这里揭封。',
    errUrlFailShort: '链接暗号没对上',
    errNoSubtle: '这个浏览器暂时没法核验，换个新版浏览器再来看这卷吧。',
    errNoSubtleShort: '换个浏览器再试',
    errException: '核验没能完成，刷新一下页面再试。',
    errExceptionShort: '刷新后再试',

    /* 状态播报表 */
    statusVerifying: '正在核验暗号…',
    statusUnsealed: '已揭封，本卷内容可查看。',       // 前缀 statusName
    statusStub: '已定位到第一张可揭封的封条，请输入暗号。',
    noteLinked: '已一并揭开本页其余 {n} 处封条'      // 供适配层复用
  };

  /* 卷宗编号 / band 卷名缺省派生（适配层会显式给出 file / bandTitle） */
  function deriveFile(id) {
    var s = String(id || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
    return 'FILE / ' + (s || '0001') + ' / 01';
  }
  function deriveBandTitle(title) {
    return String(title || '').replace(/[ ·]*(已封存|已上锁|内容)$/g, '').slice(0, 6) || '封存内容';
  }

  function prefersReduce() {
    return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }

  /* ══════════════ 锁芯面板 DOM（视觉统一）══════════════
     buildPanel(lockDef, box, index)：index===0 出完整可提交封条，
     其余（upcoming 多容器）出无 form 的 --stub 导向封条。
     两套文案（card 长版 / band 短版）始终同存 DOM，由 CSS 按档切换。 */
  function buildPanel(lockDef, box, index) {
    var i = (typeof index === 'number' && index > 0) ? index : 0;
    var uid = lockDef.id + (i > 0 ? '-' + i : '');
    var wrap = document.createElement('div');
    wrap.className = 'clk';

    if (i > 0) {
      /* ── 副封条 stub：一个按钮，无 form / input / err / status ── */
      var fileStub = esc(lockDef.file + '-' + (i + 1));
      wrap.dataset.clkSize = 'sm';
      wrap.dataset.clkShape = 'stub';
      wrap.innerHTML =
        '<div class="clk-cover" aria-hidden="true"></div>' +
        '<div class="clk-panel clk-panel--stub" role="group" data-clk-state="sealed">' +
          '<div class="clk-seam" aria-hidden="true"></div>' +
          '<div class="clk-head">' +
            '<div class="clk-stamp" aria-hidden="true">' + esc(DEFAULTS.stamp) + '</div>' +
            '<div class="clk-kicker clk-kicker-band">' + esc(lockDef.bandKicker) + '</div>' +
            '<div class="clk-file">' + fileStub + '</div>' +
          '</div>' +
          '<button class="clk-stub-btn" type="button">' + esc(lockDef.stubText) +
            '<span class="clk-sr">' + esc(DEFAULTS.stubSr) + '</span>' +
          '</button>' +
          '<div class="clk-status" role="status" aria-live="polite"></div>' +
        '</div>';
      return wrap;
    }

    /* ── 主封条：完整可提交 ── */
    var fileText = esc(lockDef.file);
    var labelText = esc(lockDef.bandTitle + DEFAULTS.labelSuffix);
    var inputTitle = esc(lockDef.bandLead + '；' + lockDef.foot);
    wrap.innerHTML =
      '<div class="clk-cover" aria-hidden="true"></div>' +
      '<div class="clk-panel" role="group"' +
        ' aria-labelledby="' + uid + '-title"' +
        ' aria-describedby="' + uid + '-lead ' + uid + '-foot"' +
        ' data-clk-state="sealed">' +
        '<div class="clk-seam" aria-hidden="true"></div>' +
        '<div class="clk-head">' +
          '<div class="clk-stamp" aria-hidden="true">' + esc(DEFAULTS.stamp) + '</div>' +
          '<div class="clk-kicker clk-kicker-card">' + esc(lockDef.kicker) + '</div>' +
          '<div class="clk-kicker clk-kicker-band">' + esc(lockDef.bandKicker) + '</div>' +
          '<div class="clk-file">' + fileText + '</div>' +
        '</div>' +
        '<div class="clk-title" id="' + uid + '-title">' +
          '<span class="clk-title-card">' + esc(lockDef.title) + '</span>' +
          '<span class="clk-title-band">' + esc(lockDef.bandTitle) + '</span>' +
        '</div>' +
        '<p class="clk-lead" id="' + uid + '-lead">' +
          '<span class="clk-lead-card">' + esc(lockDef.lead) + '</span>' +
          '<span class="clk-band-lead">' + esc(lockDef.bandLead) + '</span>' +
        '</p>' +
        '<form class="clk-form" novalidate>' +
          '<label class="clk-label" for="' + uid + '-input">' + labelText + '</label>' +
          '<input class="clk-input" id="' + uid + '-input" type="password" autocomplete="off" ' +
            'placeholder="' + esc(lockDef.placeholder) + '" ' +
            'aria-describedby="' + uid + '-lead ' + uid + '-foot" ' +
            'title="' + inputTitle + '" spellcheck="false" enterkeyhint="go">' +
          '<button class="clk-btn" type="submit">' +
            '<span class="clk-btn-label">' + esc(lockDef.btnLabel) + '</span>' +
            '<span class="clk-sr clk-btn-sr">' + esc(DEFAULTS.bandBtnSr) + '</span>' +
          '</button>' +
        '</form>' +
        '<p class="clk-err" role="alert" hidden></p>' +
        '<p class="clk-foot" id="' + uid + '-foot">' + esc(lockDef.foot) + '</p>' +
        '<div class="clk-status" role="status" aria-live="polite"></div>' +
      '</div>';
    return wrap;
  }

  /* 封条盖住期间让被盖内容退出 Tab 序与可访问树：
     pointer-events 只挡鼠标，挡不住键盘 Tab + Enter 直接触发按钮。
     只标记本库自己设置过的子节点（data-clk-inert），业务原有的 inert 不动。 */
  function setInert(box, on) {
    var children = box.children || [];
    for (var i = 0; i < children.length; i++) {
      var c = children[i];
      if (!c.classList || c.classList.contains('clk')) continue;
      if (on) {
        if (c.hasAttribute('inert')) continue;
        c.setAttribute('inert', '');
        c.dataset.clkInert = '1';
      } else if (c.dataset && c.dataset.clkInert) {
        c.removeAttribute('inert');
        delete c.dataset.clkInert;
      }
    }
  }

  /* ── 尺寸分级：宽 W × 高 H 双轴，取 box 的 content-box ── */
  function classify(w, h) {
    if (w >= 640 && h >= 280) return 'lg';
    if (w >= 420 && h >= 200) return 'md';
    if (w >= 260 && h >= 96)  return 'sm';
    return 'xs';
  }

  function applySize(wrap, def, size) {
    if (wrap.dataset.clkSize === size) return;   /* 只改属性，不重建 DOM（H8） */
    wrap.dataset.clkSize = size;
    if (wrap.dataset.clkShape !== 'stub') {
      wrap.dataset.clkShape = (size === 'lg' || size === 'md') ? 'card' : 'band';
    }
    var band = (size === 'sm' || size === 'xs');
    var input = wrap.querySelector('.clk-input');
    var label = wrap.querySelector('.clk-btn-label');
    var panel = wrap.querySelector('.clk-panel');
    /* placeholder / 按钮短版在 CSS 无法切换，随分级改属性（不聚焦、不改状态） */
    if (input) input.placeholder = band ? def.bandPlaceholder : def.placeholder;
    if (label && panel && panel.getAttribute('data-clk-state') === 'sealed') {
      label.textContent = band ? def.bandBtnLabel : def.btnLabel;
    }
  }

  function measureSize(wrap, box, def) {
    var r = box.getBoundingClientRect();
    var cs = window.getComputedStyle(box);
    function px(v) { return parseFloat(v) || 0; }
    var w = r.width  - px(cs.paddingLeft)  - px(cs.paddingRight)  - px(cs.borderLeftWidth)  - px(cs.borderRightWidth);
    var h = r.height - px(cs.paddingTop)   - px(cs.paddingBottom) - px(cs.borderTopWidth)   - px(cs.borderBottomWidth);
    var size = classify(w, h);
    /* H1 降级 1：xs + 粗指针 + ≤640px → 提升到 sm（保证 44px 触控目标） */
    if (size === 'xs' && window.innerWidth <= 640 &&
        window.matchMedia && window.matchMedia('(pointer: coarse)').matches) {
      size = 'sm';
    }
    applySize(wrap, def, size);
  }

  function watchSize(wrap, box, def) {
    /* stub 副封条固定为 band 形态，不参与尺寸分级（它是导向控件，不是揭封栏） */
    if (wrap.dataset.clkShape === 'stub') return null;
    measureSize(wrap, box, def);                 /* 首次同步兜底 */
    if (typeof ResizeObserver === 'undefined') return null;
    var ro = new ResizeObserver(function () { measureSize(wrap, box, def); });
    ro.observe(box);
    return ro;
  }

  function showErr(panel, shortText, longText) {
    var err = panel.querySelector('.clk-err');
    var band = panel.dataset.clkSize === 'sm' || panel.dataset.clkSize === 'xs';
    err.textContent = '';                        /* 先清空，兼容读屏重播相同文案（H9） */
    err.textContent = band ? shortText : longText;
    err.hidden = false;
  }

  /* unsealed 后焦点归位一次（H2）：优先 section 标题，再揭示内容首个可聚焦元素。
     在 remove() 之前调用；临时 tabindex=-1，focus 后移除，不留下额外 Tab 停留点。 */
  function restoreFocus(panel) {
    var box = panel.parentNode;
    if (!box) return;
    setInert(box, false);          /* 已核验通过：先解冻内容，下面的聚焦才落得下去 */
    var scope = (box.closest && box.closest('section')) || box;
    var target = null;
    var heads = scope.querySelectorAll('h2, h3, .section-head, .fp-head');
    for (var i = 0; i < heads.length; i++) {
      if (!heads[i].closest('.clk')) { target = heads[i]; break; }
    }
    if (!target) {
      var cands = box.querySelectorAll('a[href], button, input, select, textarea, [tabindex]:not([tabindex="-1"])');
      for (var j = 0; j < cands.length; j++) {
        if (!cands[j].closest('.clk') && !cands[j].disabled) { target = cands[j]; break; }
      }
    }
    if (!target) return;
    /* 保留 tabindex="-1"：它不进入 Tab 顺序，且移除它会让部分浏览器把焦点打回 body。
       重复揭封时若目标已有 -1 则直接复用，不重复设置。 */
    if (target.getAttribute('tabindex') !== '-1') target.setAttribute('tabindex', '-1');
    try { target.focus({ preventScroll: true }); } catch (e) { target.focus(); }
  }

  function focusInput(input) {
    try { input.focus({ preventScroll: true }); } catch (e) { input.focus(); }
  }

  /* findBox 可返回单个元素、元素数组或 NodeList；同一把锁可盖住多个容器 */
  function toBoxList(raw) {
    if (!raw) return [];
    if (typeof raw.length === 'number') return Array.prototype.slice.call(raw);
    return [raw];
  }

  /* box 是否直接挂着一个 .clk（等价于 ':scope > .clk'，但兼容性更好）。
     只认直接子节点：容器内的业务卡片即使含 .clk 字样也不会误判为「已挂锁」。 */
  function hasDirectClk(box) {
    var children = box.children || [];
    for (var i = 0; i < children.length; i++) {
      if (children[i].classList && children[i].classList.contains('clk')) return true;
    }
    return false;
  }

  /* ══════════════ 单个锁实例 ══════════════ */
  function LockInstance(lockDef) {
    this.lockDef = lockDef;
    this.panels = [];            /* { box, el, ro } 每个被盖住的容器一份面板 */
  }

  LockInstance.prototype.apply = function () {
    var self = this;
    /* 自愈：适配层可能用 innerHTML 重写容器（如 #peopleGrid 的名单渲染），
       把已 appendChild 的 .clk 冲掉，但 dataset.clk='active' 残留。此类容器
       「有 active 标记、无直接 .clk 子节点」= 封条失效，必须重挂。 */
    var boxes = [];
    toBoxList(this.lockDef.findBox()).forEach(function (b, index) {
      if (!b) return;
      if (b.dataset.clk !== 'active') { boxes.push({ box: b, index: index }); return; }
      if (hasDirectClk(b)) return;                        /* 已挂且封条完好 → 跳过 */
      /* active 但封条被冲掉：判定为失效，重挂前清理残留状态 */
      self._purgeBox(b);
      boxes.push({ box: b, index: index });
    });
    if (!boxes.length) return this.panels.length > 0;  /* 内容未就绪或已挂锁 */
    /* 空 / hidden 容器（如名单为空时的 #peopleGrid）跳过挂锁：既避免在无尺寸的
       容器上渲染封条，也避免「挂锁→observer→重挂」在内容反复重写时形成循环。
       内容就绪后 MutationObserver 会再次触发 apply 完成挂锁。 */
    boxes = boxes.filter(function (entry) {
      var visible = entry.box.getClientRects && entry.box.getClientRects().length > 0;
      if (!visible) {
        if (entry.box.dataset.clk) delete entry.box.dataset.clk;
        self._purgeBox(entry.box);
      }
      return visible;
    });
    if (!boxes.length) return this.panels.length > 0;
    boxes.forEach(function (entry) {
      var box = entry.box;
      var index = entry.index;                          /* 保留原始 index，stub 判定不受影响 */
      box.dataset.clk = 'active';
      var panel = buildPanel(self.lockDef, box, index);
      box.appendChild(panel);
      setInert(box, true);                              /* 键盘 / 读屏也进不去 */
      var ro = watchSize(panel, box, self.lockDef);
      var form = panel.querySelector('.clk-form');
      if (form) {
        form.addEventListener('submit', function (e) { self._onSubmit(e, panel); });
        self._bindPanel(panel);
      } else {
        var stubBtn = panel.querySelector('.clk-stub-btn');
        if (stubBtn) stubBtn.addEventListener('click', function () { self._onStub(panel); });
      }
      self.panels.push({ box: box, el: panel, ro: ro });
    });
    emit('lock', this.lockDef.id);
    return true;
  };

  /* 清理某 box 的旧 panel 条目（封条被 innerHTML 冲掉后 el 已游离）：断开 ro、
     从 panels 移除，防止 remove()/_onStub 误用游离节点；并清掉 active 标记。 */
  LockInstance.prototype._purgeBox = function (box) {
    this.panels = this.panels.filter(function (p) {
      if (p.box !== box) return true;
      if (p.ro) { try { p.ro.disconnect(); } catch (e) {} }
      return false;
    });
    setInert(box, false);
    if (box.dataset.clk) delete box.dataset.clk;
  };

  LockInstance.prototype.remove = function () {
    this.panels.forEach(function (p) {
      if (p.ro) { try { p.ro.disconnect(); } catch (e) {} }
      if (p.el && p.el.parentNode) p.el.parentNode.removeChild(p.el);
      setInert(p.box, false);                          /* 揭封 / 免密后恢复可交互 */
      if (p.box && p.box.dataset.clk) delete p.box.dataset.clk;
    });
    this.panels = [];
  };

  /* 主封条的输入 / Esc / 无 Web Crypto 降级绑定 */
  LockInstance.prototype._bindPanel = function (panel) {
    var self = this;
    var def = self.lockDef;
    var p = panel.querySelector('.clk-panel');
    var input = panel.querySelector('.clk-input');
    var err = panel.querySelector('.clk-err');
    var form = panel.querySelector('.clk-form');
    var btn = panel.querySelector('.clk-btn');
    var label = panel.querySelector('.clk-btn-label');
    var originStub = null;

    function bandBtn() {
      return (panel.dataset.clkSize === 'sm' || panel.dataset.clkSize === 'xs')
        ? def.bandBtnLabel : def.btnLabel;
    }

    /* 再次输入即清除 rejected 的 aria-invalid / err / 状态 */
    input.addEventListener('input', function () {
      input.removeAttribute('aria-invalid');
      if (!err.hidden) err.hidden = true;
      if (p.getAttribute('data-clk-state') === 'rejected') p.setAttribute('data-clk-state', 'sealed');
    });

    /* Esc：清空退回 sealed，焦点留输入框（若从 stub 导向过来则还给自己） */
    input.addEventListener('keydown', function (e) {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      input.value = '';
      input.removeAttribute('aria-invalid');
      err.hidden = true;
      err.textContent = '';
      p.setAttribute('data-clk-state', 'sealed');
      form.removeAttribute('aria-busy');
      btn.disabled = false;
      label.textContent = bandBtn();
      if (originStub && originStub.isConnected) {
        try { originStub.focus({ preventScroll: true }); } catch (_) { originStub.focus(); }
      } else {
        focusInput(input);
      }
    });

    /* 记录导向来源，供 Esc 归还焦点 */
    panel._setOriginStub = function (stub) { originStub = stub; };

    /* H7：无 Web Crypto 时禁用表单并明确告知，不做必然失败的假校验 */
    if (!HAS_SUBTLE) {
      input.disabled = true;
      btn.disabled = true;
      err.setAttribute('role', 'status');          /* 是环境说明，不是用户输错 */
      err.textContent = (panel.dataset.clkSize === 'sm' || panel.dataset.clkSize === 'xs')
        ? DEFAULTS.errNoSubtleShort : DEFAULTS.errNoSubtle;
      err.hidden = false;
    }
  };

  /* 副封条点击：滚动 + 主封条输入框聚焦 + 一次 status 播报 */
  LockInstance.prototype._onStub = function (panel) {
    var main = null;
    for (var i = 0; i < this.panels.length; i++) {
      if (this.panels[i].el.querySelector('.clk-input')) { main = this.panels[i]; break; }
    }
    if (!main) return;
    var input = main.el.querySelector('.clk-input');
    var status = main.el.querySelector('.clk-status');
    var reduce = prefersReduce();
    try {
      main.box.scrollIntoView({ block: 'center', behavior: reduce ? 'instant' : 'smooth' });
    } catch (e) {
      main.box.scrollIntoView();
    }
    focusInput(input);
    if (main.el._setOriginStub) main.el._setOriginStub(panel.querySelector('.clk-stub-btn'));
    if (status) { status.textContent = ''; status.textContent = DEFAULTS.statusStub; }
  };

  /* ══════════════ 状态机：sealed → verifying → rejected / unsealed ══════════════ */
  LockInstance.prototype._onSubmit = function (e, panel) {
    e.preventDefault();
    var self = this;
    var def = self.lockDef;
    var p = panel.querySelector('.clk-panel');
    var input = panel.querySelector('.clk-input');
    var err = panel.querySelector('.clk-err');
    var form = panel.querySelector('.clk-form');
    var btn = panel.querySelector('.clk-btn');
    var label = panel.querySelector('.clk-btn-label');
    var status = panel.querySelector('.clk-status');
    var val = input.value || '';
    var band = panel.dataset.clkSize === 'sm' || panel.dataset.clkSize === 'xs';

    function btnText() { return band ? def.bandBtnLabel : def.btnLabel; }
    function now() { return (window.performance && performance.now) ? performance.now() : Date.now(); }

    if (!HAS_SUBTLE) return;    /* 无 Web Crypto：表单已被禁用，兜底防御 */

    /* 空输入：不进 sha256Hex、不抖动、不进 verifying，焦点留输入框 */
    if (!val.trim()) {
      showErr(panel, DEFAULTS.errEmptyShort, def.errEmpty || DEFAULTS.errEmpty);
      focusInput(input);
      return;
    }

    /* verifying：按钮「核验中…」+ aria-busy + status 播报，≥120ms 可感知 */
    var t0 = now();
    p.setAttribute('data-clk-state', 'verifying');
    form.setAttribute('aria-busy', 'true');
    btn.disabled = true;
    label.textContent = DEFAULTS.verifyingLabel;
    if (status) { status.textContent = ''; status.textContent = DEFAULTS.statusVerifying; }
    if (document.activeElement === btn) focusInput(input);  /* 禁用按钮不丢焦点 */

    sha256Hex(val).then(function (hash) {
      var wait = Math.max(0, 120 - (now() - t0));
      return new Promise(function (res) { setTimeout(function () { res(hash); }, wait); });
    }).then(function (hash) {
      if (canUnlock(def, hash)) {
        /* ── unsealed：writeFlag 与 emit 的顺序 / 参数完全不变 ──
           只在 writeFlag 之后、remove() 之前插 180ms 状态播放（reduced-motion 为 0）。 */
        writeFlag(def.id, def.storage);
        restoreFocus(panel);                       /* remove 前归位一次（H2） */
        panel.dataset.clkUnsealing = '1';          /* 让 .clk-cover 淡出（属性，非 class） */
        p.setAttribute('data-clk-state', 'unsealed');
        form.removeAttribute('aria-busy');
        if (status) {
          var nm = def.statusName || def.bandTitle || def.id;
          status.textContent = '';
          /* 可见 .clk-note 由适配层播报通册联动，封条内用单卷版避免同句读两遍 */
          status.textContent = nm + DEFAULTS.statusUnsealed;
        }
        setTimeout(function () {
          self.remove();
          emit('unlock', def.id, hash);            /* 携带命中哈希，参数不变 */
          if (typeof def.onUnlock === 'function') {
            try { def.onUnlock(hash); } catch (e) {}
          }
        }, prefersReduce() ? 0 : 180);
      } else {
        /* ── rejected：err 变体 / 连续第 3 次给出路 / aria-invalid / 抖一次 / 清空回焦 ── */
        var n = (panel._rejectCount || 0) + 1;
        panel._rejectCount = n;
        p.setAttribute('data-clk-state', 'rejected');
        form.removeAttribute('aria-busy');
        btn.disabled = false;
        label.textContent = btnText();
        var shortText = n >= 3
          ? (def.errRepeatedShort || DEFAULTS.errRepeatedShort)
          : (def.errRejectShort || DEFAULTS.errRejectShort);
        var longText = n >= 3
          ? (def.errRepeated || DEFAULTS.errRepeated)
          : (def.errReject || DEFAULTS.errReject);
        showErr(panel, shortText, longText);
        input.setAttribute('aria-invalid', 'true');
        input.value = '';
        focusInput(input);
      }
    }).catch(function () {
      /* 校验 Promise 异常：保持 sealed，不清空输入（避免重输），按钮恢复 */
      p.setAttribute('data-clk-state', 'sealed');
      form.removeAttribute('aria-busy');
      btn.disabled = false;
      label.textContent = btnText();
      showErr(panel, DEFAULTS.errExceptionShort, DEFAULTS.errException);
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
      /* 免密开关命中：撤掉已经盖上的封条（幂等），且不写解锁标记 */
      if (openByConfig(id)) {
        var openInst = instances[id];
        if (openInst) openInst.remove();
        return;
      }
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

  /* 新增字段均为可选纯字符串；兼容 ready() 与 register() 两条入口。
     不删除 / 不改现有字段（id/title/lead/foot/localKeys/storage/findBox/onUnlock）。 */
  function normalizeLock(raw) {
    if (!raw || !raw.id) return null;
    var id = String(raw.id);
    var title = String(raw.title || DEFAULTS.title);
    var bandTitle = String(raw.bandTitle || deriveBandTitle(title));
    var def = {
      id: id,
      title: title,
      lead: String(raw.lead || DEFAULTS.lead),
      foot: String(raw.foot || ((raw.storage === 'local') ? DEFAULTS.footLocal : DEFAULTS.footSession)),
      localKeys: (raw.localKeys || []).map(function (k) { return String(k); }),
      storage: raw.storage === 'local' ? 'local' : 'session',
      findBox: (typeof raw.findBox === 'function')
        ? raw.findBox
        : function () { return document.querySelector('[data-crypto-lock="' + id + '"]'); },
      onUnlock: (typeof raw.onUnlock === 'function') ? raw.onUnlock : null,

      /* └─ 以下为 Phase 3 新增的可选文案字段（纯字符串）──────────── */
      kicker: String(raw.kicker || DEFAULTS.kicker),
      bandKicker: String(raw.bandKicker || DEFAULTS.bandKicker),
      file: String(raw.file || deriveFile(id)),
      bandTitle: bandTitle,
      bandLead: String(raw.bandLead || DEFAULTS.bandLead),
      placeholder: String(raw.placeholder || DEFAULTS.placeholder),
      bandPlaceholder: String(raw.bandPlaceholder || DEFAULTS.bandPlaceholder),
      btnLabel: String(raw.btnLabel || DEFAULTS.btnLabel),
      bandBtnLabel: String(raw.bandBtnLabel || DEFAULTS.bandBtnLabel),
      statusName: String(raw.statusName || bandTitle),
      stubText: String(raw.stubText || DEFAULTS.stubText),
      errEmpty: String(raw.errEmpty || DEFAULTS.errEmpty),
      errReject: String(raw.errReject || DEFAULTS.errReject),
      errRejectShort: String(raw.errRejectShort || DEFAULTS.errRejectShort),
      errRepeated: String(raw.errRepeated || DEFAULTS.errRepeated),
      errRepeatedShort: String(raw.errRepeatedShort || DEFAULTS.errRepeatedShort)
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

    /* 运行期切换全站免密开关（控制台调试用）：
       CryptoLock.setOpenAll(false) 立即恢复上锁，无需改文件 / 刷新 */
    setOpenAll: function (on) {
      var c = (window.LOCK_CONFIG && typeof window.LOCK_CONFIG === 'object')
        ? window.LOCK_CONFIG : (window.LOCK_CONFIG = {});
      c.openAll = !!on;
      ensureAllLocked();
      return c.openAll;
    },

    /* 改了 window.LOCK_CONFIG 之后手动重扫一次（keepLocked / openIds 变更用） */
    refresh: function () {
      ensureAllLocked();
      return window.CryptoLock;
    },

    /* 查询某把锁当前是否被配置直接放开（不校验暗号） */
    isOpenByConfig: openByConfig,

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
    hash: sha256Hex,

    /* 供适配层读取默认文案 / 状态播报模板（只读引用） */
    _defaults: DEFAULTS
  };
})();
