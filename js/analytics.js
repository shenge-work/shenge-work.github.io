/* ══════════════════════════════════════════════════════════════════════
   站点可观测埋点 · ANALYTICS
   ──────────────────────────────────────────────────────────────────────
   接三家免费服务，配置留空就不加载、不发任何请求：
     · Umami Cloud  —— 访问统计（PV / UV / 来源 / 设备 / 自定义事件）
     · Cloudflare Web Analytics —— 独立的第二份访问统计（无 cookie、无事件），
       与 Umami 互为备份：任一路被拦或额度打满，另一路仍能看出量
     · Microsoft Clarity —— 行为录屏 + 热点图（可选）
   只需填下面 CONFIG，其余代码不用动。
   file:// 双击打开、localhost 预览时自动跳过，不会污染线上数据。
   ══════════════════════════════════════════════════════════════════════ */
(function () {
  'use strict';

  var CONFIG = {
    /* Umami Cloud：Dashboard → 你的站点 → Settings → Website ID（UUID） */
    umamiWebsiteId: '5c0668b9-2d66-4cfc-ac6b-b0df4cc570bc',
    umamiScriptSrc: 'https://cloud.umami.is/script.js',

    /* Microsoft Clarity：Project ID（10 位字母数字），不需要可留空 */
    clarityProjectId: 'z9bfezprgd',

    /* Cloudflare Web Analytics：控制台 → Web Analytics → 添加站点后，
       JS snippet 里 "token" 的值（32 位十六进制）。留空则不加载。
       它与 Umami 是两条独立的采集路，任一被浏览器插件拦掉都还有另一条。 */
    cfBeaconToken: 'e8d13ee29814404299a92efbdea4b73e',

    /* 是否记录浏览深度（25% / 50% / 75% / 100%） */
    trackScrollDepth: true
  };

  /* 防重复加载 */
  if (window.__portfolioAnalyticsLoaded) return;
  window.__portfolioAnalyticsLoaded = true;

  var host = location.hostname;
  if (location.protocol === 'file:' || !host || host === 'localhost' || host === '127.0.0.1' || host.indexOf('192.168.') === 0) return;

  /* ── 服务加载 ─────────────────────────────────────────────────────── */
  function loadUmami() {
    if (!CONFIG.umamiWebsiteId) return;
    var s = document.createElement('script');
    s.defer = true;
    s.src = CONFIG.umamiScriptSrc;
    s.setAttribute('data-website-id', CONFIG.umamiWebsiteId);
    document.head.appendChild(s);
  }

  function loadClarity() {
    if (!CONFIG.clarityProjectId) return;
    (function (c, l, a, r, i, t, y) {
      c[a] = c[a] || function () { (c[a].q = c[a].q || []).push(arguments); };
      t = l.createElement(r);
      t.async = 1;
      t.src = 'https://www.clarity.ms/tag/' + i;
      y = l.getElementsByTagName(r)[0];
      y.parentNode.insertBefore(t, y);
    })(window, document, 'clarity', 'script', CONFIG.clarityProjectId);
  }

  /* Cloudflare Web Analytics：只记页面浏览，不含自定义事件；
     与 Umami 并行上报，任何一路失败都静默，不影响另一路和页面本身。 */
  function loadCloudflareBeacon() {
    if (!CONFIG.cfBeaconToken) return;
    var s = document.createElement('script');
    s.type = 'module';  /* 官方片段就是 module，天然 defer */
    s.src = 'https://static.cloudflareinsights.com/beacon.min.js';
    s.setAttribute('data-cf-beacon', JSON.stringify({ token: CONFIG.cfBeaconToken }));
    s.onerror = function () { /* 脚本不可达就放弃，静默 */ };
    document.head.appendChild(s);
  }

  /* ── 统一上报出口 ─────────────────────────────────────────────────── */
  function track(name, data) {
    try {
      if (window.umami && typeof window.umami.track === 'function') {
        window.umami.track(name, data || {});
      }
    } catch (e) {}
    try {
      if (typeof window.clarity === 'function') window.clarity('event', name);
    } catch (e) {}
  }
  window.portfolioTrack = track;

  /* ── 页面级基础事件 ───────────────────────────────────────────────── */
  function currentTheme() {
    return document.documentElement.getAttribute('data-theme');
  }

  var page = location.pathname.indexOf('resume') >= 0 ? 'resume' : 'portfolio';
  track('page_kind', { page: page });

  if (currentTheme()) track('theme_view', { theme: currentTheme() });

  /* ── 点击事件：统一委托，不侵入 main.js ───────────────────────────── */
  function attr(el, name) {
    return (el && el.getAttribute) ? (el.getAttribute(name) || '') : '';
  }

  function projectLabel() {
    var no = document.getElementById('modalNo');
    return no ? (no.textContent || '').trim() : '';
  }

  /* ── 页脚「推荐的人」 ────────────────────────────────────────────────
     曝光（分母）与点击（分子）配对，才谈得上这块的转化率：
       people_impression  卡片有 50% 进入视口并停留 1 秒（每人每次会话一次）
       people_click      点卡片跳出去，带 person / rank / host
     卡片由 main.js 渲染，且「先快照、再云端覆盖」可能重绘，
     所以用 MutationObserver 盯 #peopleGrid，重绘后重新观察新节点。 */
  function personMeta(card) {
    var grid = document.getElementById('peopleGrid');
    var host = attr(card, 'href').split('/')[2] || '';
    return {
      person: attr(card, 'data-person') || (card.textContent || '').trim().slice(0, 24),
      rank: attr(card, 'data-person-rank'),
      host: host.replace(/^www\./, ''),
      total: String(grid ? grid.querySelectorAll('.fp-card').length : '')
    };
  }

  function initPeopleTracking() {
    var grid = document.getElementById('peopleGrid');
    if (!grid) return;

    var impressionFired = {};   /* person → 已计曝光，重绘不会重复加分母 */
    var marked = typeof WeakSet === 'function' ? new WeakSet() : null;
    var timers = typeof WeakMap === 'function' ? new WeakMap() : null;
    var io = null;

    function fire(card) {
      if (marked && marked.has(card)) return;
      var meta = personMeta(card);
      if (!meta.person || impressionFired[meta.person]) return;
      impressionFired[meta.person] = 1;
      if (marked) marked.add(card);
      track('people_impression', meta);
    }

    if (typeof IntersectionObserver === 'function') {
      io = new IntersectionObserver(function (entries) {
        for (var i = 0; i < entries.length; i++) {
          var en = entries[i];
          var t = timers && timers.get(en.target);
          if (!en.isIntersecting) {
            if (t) { clearTimeout(t); timers.delete(en.target); }
            continue;
          }
          if (t || (marked && marked.has(en.target))) continue;
          /* 停留 1 秒才算看见，划过不算 */
          t = setTimeout(function (el) {
            return function () {
              if (timers) timers.delete(el);
              fire(el);
            };
          }(en.target), 1000);
          if (timers) timers.set(en.target, t);
        }
      }, { threshold: 0.5 });
    }

    function scan() {
      if (!io) return;
      var cards = grid.querySelectorAll('.fp-card');
      for (var i = 0; i < cards.length; i++) io.observe(cards[i]);
    }

    /* 没有 IntersectionObserver 的老浏览器：退化成一进页面就记曝光，
       分母会偏大（把没滚到页脚的人也算进去），但不会漏记 */
    function fallback() {
      var cards = grid.querySelectorAll('.fp-card');
      for (var i = 0; i < cards.length; i++) fire(cards[i]);
    }

    if (typeof MutationObserver === 'function') {
      new MutationObserver(scan).observe(grid, { childList: true });
    }
    if (io) scan(); else fallback();
  }

  function handleClick(e) {
    var target = e.target;
    if (!target || target.nodeType !== 1) target = target.parentNode;
    if (!target || !target.closest) return;

    /* 项目卡片 → 打开项目档案 */
    var card = target.closest('.proj-card');
    if (card) {
      track('project_open', { project: attr(card, 'data-proj') });
      return;
    }

    /* 页脚推荐的人 → 细分到具体是谁，但仍继续往下走 outbound，
       让「站外链接总量」这条老曲线不断档（一次点击只算一次 outbound）。 */
    var person = target.closest('.fp-card');
    if (person) {
      var pm = personMeta(person);
      /* Clarity 没有事件属性，用 session tag 兜住「这段录屏点的是谁」 */
      try {
        if (typeof window.clarity === 'function') window.clarity('set', 'people_clicked', pm.person);
      } catch (err) {}
      track('people_click', pm);
    }

    /* 打印预览弹窗里「按此效果打印 / 保存 PDF」由 js/print-preview.js 动态注入，
       没有 onclick 属性也没有 data-analytics，只能按 [data-pv-print] 认领。
       这才是真正调用 window.print() 的那一下，漏斗「打印导出」用它当分子。 */
    if (target.closest('[data-pv-print]')) {
      track('resume_print', { mode: 'color' });
      return;
    }

    var el = target.closest('[data-analytics], button, a');
    if (!el) return;

    /* 显式声明优先：data-analytics="事件名" */
    var custom = attr(el, 'data-analytics');
    if (custom) {
      track(custom, { label: attr(el, 'data-analytics-label') });
      return;
    }

    var id = el.id || '';
    var href = attr(el, 'href');
    var onclick = attr(el, 'onclick');

    /* 固定控件 */
    if (id === 'shareBtn') { track('share_card_open'); return; }
    if (id === 'shareDownload') { track('share_card_download'); return; }
    if (id === 'videoPlay') { track('project_video_play', { project: projectLabel() }); return; }
    if (id === 'menuBtn') { track('menu_toggle'); return; }
    if (id === 'themeNextBtn') { track('theme_switch', { mode: 'next', to: currentTheme() }); return; }
    if (id === 'themeAutoBtn') { track('theme_switch', { mode: 'auto' }); return; }
    if (id === 'eofEgg') { track('eof_click'); return; }
    if (id === 'btnLongImage') { track('resume_long_image'); return; }
    if (id === 'lgDownload') { track('resume_long_image_download'); return; }

    /* 打印 / 导出
       注意：按钮写的是 onclick="openPrintPreview()"，大小写敏感的 indexOf('print')
       匹配不到（P 是大写），历史上 resume_print 因此一直是 0 —— 这里统一转小写再判。
       打开预览与真正导出分成两个事件：预览只是意愿，导出才是漏斗的转化。 */
    var onClickLower = (onclick || '').toLowerCase();
    if (onClickLower.indexOf('openprintpreview') >= 0) {
      track('resume_print_preview');
      return;
    }
    if (onClickLower.indexOf('print') >= 0) {
      track('resume_print', { mode: onClickLower.indexOf('printbw') >= 0 ? 'bw' : 'color' });
      return;
    }

    /* 简历页跳转 */
    if (href.indexOf('resume.html') >= 0) {
      track('resume_open', { mode: attr(el, 'target') === '_blank' ? 'preview' : 'view' });
      return;
    }

    /* 联系方式 */
    if (href.indexOf('mailto:') === 0) { track('contact_click', { method: 'email' }); return; }
    if (href.indexOf('tel:') === 0) { track('contact_click', { method: 'phone' }); return; }

    /* 站内锚点 */
    if (href.indexOf('#') === 0 && href.length > 1) {
      track('nav_jump', { section: href.slice(1), from: page });
      return;
    }

    /* 返回主页 */
    if (href.indexOf('index.html') >= 0) { track('back_home'); return; }

    /* 站外链接 */
    if (/^https?:\/\//i.test(href)) {
      var linkHost = href.split('/')[2] || '';
      if (linkHost.indexOf(host) === -1) track('outbound', { host: linkHost, url: href });
    }
  }

  /* ── 浏览深度 ─────────────────────────────────────────────────────── */
  function initScrollDepth() {
    if (!CONFIG.trackScrollDepth) return;
    var marks = [25, 50, 75, 100];
    var fired = {};
    var queued = false;

    function check() {
      queued = false;
      var doc = document.documentElement;
      var scrollTop = window.pageYOffset || doc.scrollTop || 0;
      var total = doc.scrollHeight - window.innerHeight;
      if (total <= 0) return;
      var pct = (scrollTop / total) * 100;
      for (var i = 0; i < marks.length; i++) {
        var m = marks[i];
        if (!fired[m] && pct >= m) {
          fired[m] = 1;
          track('scroll_depth', { depth: m + '%', page: page });
        }
      }
    }

    window.addEventListener('scroll', function () {
      if (queued) return;
      queued = true;
      setTimeout(check, 200);
    }, { passive: true });
    check();
  }

  /* ── 启动 ─────────────────────────────────────────────────────────── */
  document.addEventListener('click', handleClick, true);
  initPeopleTracking();
  initScrollDepth();
  loadUmami();
  loadCloudflareBeacon();
  loadClarity();
})();