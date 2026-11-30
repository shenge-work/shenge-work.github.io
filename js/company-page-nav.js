/* ════════════════════════════════════════════════════════
   company-page-nav.js · 公司档案独立页（company.html?c=id）导航增强
   ────────────────────────────────────────────────────────
   零依赖，Astro/React 版与旧版 company.html 共用。只做增强、不改档案内容：
     ① 档案工具条：全部档案 / 上一家 / 下一家 / 章节目录 / 任职佐证 / 一键展开
     ② 章节目录：按渲染后的板块标题生成，自动给板块补锚点，跳到折叠板块时先展开
     ③ 阅读进度条 + 回顶按钮（长页 4500–6100px，原来没有任何页面级导航）
     ④ 修正「0 条信息 · 已折叠」这类空计数文案（独立页局部修正，抽屉不受影响）
   公司序列来自 <body data-cp-profiles>（由两个页面入口从同一份档案数据注入），
   拿不到时回退 window.CompanyProfile.list()，再拿不到就只隐藏前后切换按钮。
   ════════════════════════════════════════════════════════ */
(function () {
  'use strict';

  var root = document.getElementById('cpPageBody');
  if (!root) return;
  var reduce = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  var OBS = { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] };

  var bar = null, toc = null, tocBtn = null, expandBtn = null, fab = null, progress = null;
  var timer = null, ticking = false, mo = null;

  function profiles() {
    var arr = [];
    try { arr = JSON.parse(document.body.getAttribute('data-cp-profiles') || '[]') || []; } catch (e) { arr = []; }
    if (!arr.length && window.CompanyProfile && window.CompanyProfile.list) {
      try {
        arr = window.CompanyProfile.list().map(function (x) {
          return { id: x.id, name: x.shortName || x.name };
        });
      } catch (e) { arr = []; }
    }
    return arr.filter(function (x) { return x && x.id; });
  }

  function currentId() {
    try { return new URLSearchParams(location.search).get('c') || ''; } catch (e) { return ''; }
  }

  /* 保持当前路径（Cloudflare Pages 会把 /company.html 308 到 /company），
     只改 query，避免每次切换公司都多一跳重定向。 */
  function pageUrl(id) {
    try {
      var u = new URL(location.href);
      if (id) u.searchParams.set('c', id); else u.searchParams.delete('c');
      return u.pathname + u.search;
    } catch (e) { return id ? '?c=' + encodeURIComponent(id) : location.pathname; }
  }

  function mk(tag, cls, text) {
    var el = document.createElement(tag);
    if (cls) el.className = cls;
    if (text != null) el.textContent = text;
    return el;
  }

  function mkBtn(label, href, title, aria) {
    var el = mk(href == null ? 'button' : 'a', 'cpn-btn');
    if (href == null) el.type = 'button'; else el.href = href;
    if (label != null) el.textContent = label;
    if (title) el.title = title;
    if (aria) el.setAttribute('aria-label', aria);
    return el;
  }

  function closeToc() {
    if (!toc || toc.hidden) return;
    toc.hidden = true;
    if (tocBtn) { tocBtn.setAttribute('aria-expanded', 'false'); tocBtn.classList.remove('is-active'); }
  }

  function toggleToc() {
    if (!toc || !tocBtn) return;
    if (toc.hidden) { buildToc(); toc.hidden = false; tocBtn.setAttribute('aria-expanded', 'true'); tocBtn.classList.add('is-active'); }
    else closeToc();
  }

  function mountBar() {
    if (bar && bar.parentNode === root) { ensureProofButton(); return; }
    var p = profiles(), cid = currentId(), idx = -1;
    for (var i = 0; i < p.length; i++) { if (p[i].id === cid) { idx = i; break; } }

    bar = mk('div', 'cpn-bar');
    bar.setAttribute('role', 'toolbar');
    bar.setAttribute('aria-label', '公司档案导航');

    /* 长/短文案交给 CSS 伪元素切换，避免 DOM 里同时留两份文字 */
    var all = mkBtn(null, pageUrl(''), null, '返回全部公司档案');
    all.setAttribute('data-cpn-long', '← 全部档案');
    all.setAttribute('data-cpn-short', '档案');
    bar.appendChild(all);

    var prev = mkBtn('‹', idx > 0 ? pageUrl(p[idx - 1].id) : null,
      idx > 0 ? '上一家：' + (p[idx - 1].name || '') : '已经是第一份档案', '上一家公司档案');
    var next = mkBtn('›', (idx >= 0 && idx < p.length - 1) ? pageUrl(p[idx + 1].id) : null,
      (idx >= 0 && idx < p.length - 1) ? '下一家：' + (p[idx + 1].name || '') : '已经是最后一份档案', '下一家公司档案');
    if (idx <= 0) prev.disabled = true;
    if (idx < 0 || idx >= p.length - 1) next.disabled = true;
    bar.appendChild(prev);
    bar.appendChild(mk('span', 'cpn-pos', p.length ? (idx >= 0 ? (idx + 1) + ' / ' + p.length : '— / ' + p.length) : ''));
    bar.appendChild(next);
    bar.appendChild(mk('span', 'cpn-spacer'));

    /* 目录：按钮 + 浮层放在同一个定位容器里 */
    var wrap = mk('div', 'cpn-wrap');
    tocBtn = mkBtn('☰ 目录', null, null, '打开章节目录');
    tocBtn.setAttribute('aria-expanded', 'false');
    tocBtn.setAttribute('aria-haspopup', 'true');
    tocBtn.addEventListener('click', function (ev) { ev.stopPropagation(); toggleToc(); });
    toc = mk('div', 'cpn-toc');
    toc.hidden = true;
    toc.setAttribute('role', 'navigation');
    toc.setAttribute('aria-label', '章节目录');
    toc.addEventListener('click', onTocClick);
    wrap.appendChild(tocBtn); wrap.appendChild(toc);
    bar.appendChild(wrap);

    expandBtn = mkBtn('展开全部 ↓', null, '展开或收起本页所有长板块');
    expandBtn.setAttribute('data-cpn-mobile', '展开');
    expandBtn.addEventListener('click', toggleAll);
    bar.appendChild(expandBtn);

    root.insertBefore(bar, root.firstChild);
    ensureProofButton();
  }

  /* 佐证材料板块由 React / 桥接脚本挂载，可能晚于工具条出现，按需补按钮 */
  function ensureProofButton() {
    if (!bar || bar.querySelector('[data-cpn-proof]') || !root.querySelector('#cp-proof')) return;
    var proof = mkBtn('↓ 任职佐证', '#cp-proof', '跳到本页末尾的任职佐证材料');
    proof.setAttribute('data-cpn-proof', '1');
    proof.setAttribute('data-cpn-mobile', '↓ 佐证');
    proof.addEventListener('click', function (ev) {
      ev.preventDefault();
      var t = document.getElementById('cp-proof');
      if (t) t.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
    });
    bar.insertBefore(proof, expandBtn);
  }

  /* 高管介绍从档案头搬到主体：旧版 renderPanel() 与抽屉共用，抽屉布局不动，
     所以只在独立页把已渲染的轮播节点「搬」进 KPI 之后的主体章节。
     事件本来就是 document 级委托，移动节点不会丢轮播 / 展开交互。 */
  function relocateExec() {
    var exec = root.querySelector('.cp-head .cp-head-exec');
    if (!exec || exec.closest('.cpn-exec-sec')) return;
    var sec = mk('section', 'cp-sec cpn-exec-sec');
    sec.id = 'cpn-exec';
    sec.appendChild(mk('h4', 'cp-sec-title', '高管介绍'));
    sec.appendChild(exec);
    var kpi = root.querySelector('.cp-sec-first');
    var head = root.querySelector('.cp-head');
    if (kpi && kpi.parentNode === root) root.insertBefore(sec, kpi.nextSibling);
    else if (head && head.parentNode === root) root.insertBefore(sec, head.nextSibling);
    else root.appendChild(sec);
  }

  function sectionFor(head) {
    return head.closest ? (head.closest('section, footer') || head.parentElement) : head.parentElement;
  }

  function headText(head) {
    var label = head.querySelector('.cp-fold-label');
    var text = (label ? label.textContent : head.textContent) || '';
    var en = head.querySelector('.cp-sec-en');
    if (en && en.textContent) text = text.split(en.textContent)[0];
    return text.replace(/\s+/g, ' ').replace(/^[▸▾]\s*/, '').trim();
  }

  function buildToc() {
    if (!toc) return;
    while (toc.firstChild) toc.removeChild(toc.firstChild);
    toc.appendChild(mk('p', 'cpn-toc-title', '章节目录 · 点击直达'));
    var heads = root.querySelectorAll('.cp-sec-title, .cp-src-title, .cp-chart-head h4');
    for (var i = 0; i < heads.length; i++) {
      var head = heads[i], sec = sectionFor(head);
      if (!sec) continue;
      if (!sec.id) sec.id = 'cpn-sec-' + (i + 1);
      var text = headText(head);
      if (!text) continue;
      var a = mk('a', 'cpn-toc-link', text);
      a.href = '#' + sec.id;
      a.setAttribute('data-cpn-target', sec.id);
      toc.appendChild(a);
    }
  }

  function onTocClick(ev) {
    var a = ev.target.closest ? ev.target.closest('a[data-cpn-target]') : null;
    if (!a) return;
    ev.preventDefault();
    var id = a.getAttribute('data-cpn-target');
    var target = document.getElementById(id);
    if (!target) return;
    /* 目标是收起的长板块时先展开，否则跳过去仍只看到 132px 的裁剪内容 */
    if (target.classList && target.classList.contains('is-folded')) {
      var trigger = target.querySelector('.cp-fold-trigger');
      if (trigger) trigger.click();
    }
    closeToc();
    target.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
  }

  function syncExpandLabel() {
    if (!expandBtn) return;
    var total = root.querySelectorAll('.cp-foldable').length;
    var folded = root.querySelectorAll('.cp-foldable.is-folded').length;
    expandBtn.disabled = total === 0;
    expandBtn.setAttribute('data-cpn-mode', folded ? 'expand' : 'collapse');
    expandBtn.textContent = folded ? '展开全部 ↓' : '收起全部 ↑';
    expandBtn.setAttribute('data-cpn-mobile', folded ? '展开' : '收起');
  }

  function toggleAll() {
    if (!expandBtn) return;
    var mode = expandBtn.getAttribute('data-cpn-mode');
    var boxes = root.querySelectorAll('.cp-foldable');
    for (var i = 0; i < boxes.length; i++) {
      var box = boxes[i], folded = box.classList.contains('is-folded');
      if ((mode === 'expand' && folded) || (mode === 'collapse' && !folded)) {
        var trigger = box.querySelector('.cp-fold-trigger');
        if (trigger) trigger.click();
      }
    }
    setTimeout(syncExpandLabel, 0);
  }

  /* BOSS 板块的 info 列表已下线但计数仍传 0，UI 会出现「0 条信息 · 已折叠」。
     独立页范围内改成中性文案；React 重渲染后由 observer 再次修正。 */
  function fixEmptyMeta() {
    var metas = root.querySelectorAll('.cp-fold-meta');
    for (var i = 0; i < metas.length; i++) {
      var el = metas[i];
      if (el.textContent.indexOf('0 条信息') === 0) {
        el.textContent = el.textContent.replace('0 条信息', '平台口径');
      }
    }
  }

  function onScroll() {
    if (ticking) return;
    ticking = true;
    (window.requestAnimationFrame || function (fn) { fn(); })(function () {
      ticking = false;
      var max = document.documentElement.scrollHeight - window.innerHeight;
      var y = window.scrollY || window.pageYOffset || 0;
      if (progress) progress.style.width = (max > 0 ? Math.min(100, y / max * 100) : 0) + '%';
      if (fab) fab.classList.toggle('is-visible', y > 560);
    });
  }

  function refresh() {
    if (root.querySelector('.cp-head')) {
      relocateExec();
      mountBar();
      if (toc && !toc.hidden) buildToc();
      fixEmptyMeta();
      syncExpandLabel();
    }
    onScroll();
  }

  function refreshSafe() {
    /* 断开 → 刷新 → 重连：本脚本自己插入/修改的节点不会再次触发 observer，
       避免「注入工具条 → observer → 再注入」死循环。 */
    if (mo) mo.disconnect();
    try { refresh(); } finally { if (mo) mo.observe(root, OBS); }
  }

  function schedule() {
    clearTimeout(timer);
    timer = setTimeout(refreshSafe, 90);
  }

  function initChrome() {
    progress = mk('div', 'cpn-progress');
    progress.setAttribute('aria-hidden', 'true');
    document.body.appendChild(progress);
    fab = mk('button', 'cpn-fab', '↑');
    fab.type = 'button';
    fab.title = '回到页首';
    fab.setAttribute('aria-label', '回到页首');
    fab.addEventListener('click', function () {
      window.scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' });
    });
    document.body.appendChild(fab);
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    document.addEventListener('click', function (e) {
      if (!toc || toc.hidden) return;
      if (toc.contains(e.target) || (tocBtn && tocBtn.contains(e.target))) return;
      closeToc();
    });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeToc(); });
  }

  initChrome();
  if (window.MutationObserver) {
    mo = new MutationObserver(schedule);
    mo.observe(root, OBS);
  }
  refreshSafe();
  /* React 岛水合慢 / 桥接组件后挂载时的兜底 */
  setTimeout(refreshSafe, 600);
  /* 深链骨架兜底：岛脚本加载失败时不要让用户卡在「载入中」，回退到 SSR 列表 */
  setTimeout(function () {
    if (!root.querySelector('.cp-head')) document.documentElement.classList.remove('cp-route-detail');
  }, 3500);
})();
