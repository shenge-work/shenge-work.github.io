/* ════════════════════════════════════════════════════════════
   项目档案库 / PROJECT ARCHIVE（projects.html）
   ────────────────────────────────────────────────────────────
   数据源：data/site-data.js（window.SITE_DATA，与首页同一份快照）
   · 首页横向轨道只渲染 featured !== false 的精选项目
   · 本页渲染全量：企业项目（projects）+ 个人作品（works）
   · 卡片 HTML 与首页 js/main.js 同构，只是从轨道改成网格 + 分页
   · 分页状态写进 URL（?f=all&p=2），可直接分享到某一页
   ════════════════════════════════════════════════════════════ */
(function () {
  'use strict';

  var PAGE_SIZE = 6;                       /* 每页 6 张：桌面 3 列 × 2 行 */
  var FILTERS = ['all', 'pick', 'company', 'work'];
  var TOPBAR_OFFSET = 84;                  /* 翻页回滚时让开吸顶栏 */

  function $(id) { return document.getElementById(id); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }
  function escA(s) {
    return esc(s).replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function isFeatured(item) { return item.featured !== false; }

  /* ══════════════ 数据 ══════════════ */
  function loadData() {
    if (window.SITE_DATA) return Promise.resolve(window.SITE_DATA);
    return fetch('data/site-data.json?v=' + Date.now(), { cache: 'no-cache' })
      .then(function (res) {
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return res.json();
      });
  }

  /* 统一成一条可筛选的条目流：企业项目在前、个人作品在后，各自保持数据顺序 */
  function buildItems(d) {
    var items = [];
    (d.projects || []).forEach(function (p, i) {
      items.push({ kind: 'project', idx: i, data: p, no: p.no || '' });
    });
    (d.works || []).forEach(function (w, i) {
      items.push({ kind: 'work', idx: i, data: w, no: w.no || '' });
    });
    return items;
  }

  /* ══════════════ 卡片（与首页同款外壳） ══════════════ */
  function projectCard(p, i) {
    return '<article class="proj-card" data-archive-proj="' + i + '" tabindex="0" role="button" aria-label="查看项目 ' + escA(p.title) + ' 的详情">' +
      '<div class="proj-media"><img src="' + escA(p.img) + '" alt="' + escA(p.imgAlt) + '" width="640" height="360" loading="lazy" decoding="async">' +
      '<span class="proj-no" aria-hidden="true">' + esc(p.no) + '</span>' +
      '<span class="proj-hover-ui" aria-hidden="true"><span class="proj-hover-btn">查看详情 <i>▶</i></span></span></div>' +
      '<div class="proj-body"><div class="proj-meta">' +
      '<span class="proj-co"' + (p.company ? '' : ' hidden') + '>' + esc(p.company || '') + '</span>' +
      (p.url
        ? '<a class="proj-link" href="' + escA(p.url) + '" target="_blank" rel="noopener noreferrer" aria-label="打开 ' + escA(p.title) + ' 线上产品">线上产品 ↗</a>'
        : (p.note ? '<span class="proj-note">' + esc(p.note) + '</span>' : '')) +
      '<span class="tag ' + (p.badgeCls || 'tag-orange') + '">' + esc(p.badge) + '</span>' +
      '<span class="proj-year">' + esc(p.year) + '</span></div>' +
      '<h3 class="proj-title">' + esc(p.title) + ' <span class="proj-title-en">' + esc(p.titleEn) + '</span></h3>' +
      '<p class="proj-desc">' + esc(p.desc) + '</p>' +
      '<div class="proj-stack">' + (p.stackTags || []).map(function (s) { return '<span>' + esc(s) + '</span>'; }).join('') + '</div></div></article>';
  }

  function workCard(w) {
    var up = w.status === 'upcoming';
    var dev = w.status === 'in-progress';
    var caseHref = w.detailId ? 'work/' + escA(w.detailId) + '.html' : '';
    var _cardHit = caseHref
      ? '<a class="work-card-hit" href="' + caseHref + '" tabindex="-1" aria-hidden="true"></a>'
      : '';
    var stamp = dev ? 'IN PROGRESS' : (up ? 'CONCEPT' : '');
    var badge = up ? '预告 · 规划中' : (dev ? '开发中 · 持续迭代' : '开源项目');
    var badgeCls = dev ? 'tag-blue' : 'tag-orange';
    var links = up
      ? '<span class="proj-note">规划中 · 敬请期待</span>'
      : ((w.live ? '<a class="proj-link" href="' + escA(w.live) + '" target="_blank" rel="noopener noreferrer" aria-label="在线访问 ' + escA(w.title) + '">在线访问 ↗</a>' : '') +
         (w.github ? '<a class="proj-link" href="' + escA(w.github) + '" target="_blank" rel="noopener noreferrer" aria-label="查看 ' + escA(w.title) + ' 的 GitHub 源码">GitHub 源码 ↗</a>' : '') ||
         '<span class="proj-note">源码未公开</span>');
    var coverFoot = (w.tech || []).slice(0, 3).join(' / ');
    var numMatch = /(\d+)/.exec(w.no || '');
    var num = numMatch ? numMatch[1] : '';
    if (num && num.length < 2) num = '0' + num;
    var coverSrc = w.img || (num ? 'images/work-' + num + '.jpg' : '');
    return '<article class="proj-card work-card' + (caseHref ? ' has-case' : '') + (up ? ' work-upcoming' : '') + (dev ? ' work-dev' : '') + '"' +
      (caseHref ? ' data-work-link="' + caseHref + '" tabindex="0" role="link"' : ' role="group"') +
      ' aria-label="' + (caseHref ? '查看 ' + escA(w.title) + ' 的作品案例' : escA(w.title) + ' · ' + esc(badge)) + '">' +
      _cardHit +
      '<div class="proj-media work-cover' + (up ? ' work-cover-upcoming' : '') + (dev ? ' work-cover-dev' : '') + '">' +
      '<span class="work-cover-fallback" aria-hidden="true">' +
      '<span class="work-cover-en">' + esc(w.titleEn) + '</span>' +
      '<span class="work-cover-foot">' + esc(coverFoot) + '</span></span>' +
      (coverSrc ? '<img class="work-cover-img" src="' + escA(coverSrc) + '" alt="' + escA(w.title + ' · 作品视觉图') + '" width="1280" height="720" loading="lazy" decoding="async">' : '') +
      '<span class="proj-no" aria-hidden="true">' + esc(w.no) + '</span>' +
      (stamp ? '<span class="work-cover-stamp" aria-hidden="true">' + stamp + '</span>' : '') +
      (caseHref ? '<span class="proj-hover-ui" aria-hidden="true"><span class="proj-hover-btn">查看案例 <i>▶</i></span></span>' : '') +
      '</div>' +
      '<div class="proj-body">' +
      '<div class="proj-meta">' +
      '<span class="proj-co">个人作品</span>' +
      links +
      '<span class="tag ' + badgeCls + '">' + esc(badge) + '</span>' +
      '</div>' +
      '<h3 class="proj-title">' + esc(w.title) + ' <span class="proj-title-en">' + esc(w.titleEn) + '</span></h3>' +
      '<p class="proj-desc">' + esc(w.desc) + '</p>' +
      '<div class="proj-stack">' + (w.tech || []).map(function (t) {
        return '<span>' + esc(t) + '</span>';
      }).join('') + '</div></div></article>';
  }

  /* ══════════════ 状态 ══════════════ */
  var state = { filter: 'all', page: 1 };
  var allItems = [];
  var projects = [];
  var filtered = [];

  function filterMatch(item) {
    if (state.filter === 'pick') return isFeatured(item.data);
    if (state.filter === 'company') return item.kind === 'project';
    if (state.filter === 'work') return item.kind === 'work';
    return true;
  }

  function pageCount() { return Math.max(1, Math.ceil(filtered.length / PAGE_SIZE)); }

  function readUrl() {
    var q = new URLSearchParams(location.search);
    var f = q.get('f');
    var p = parseInt(q.get('p'), 10);
    if (FILTERS.indexOf(f) >= 0) state.filter = f;
    if (p > 0) state.page = p;
  }

  function syncUrl() {
    try {
      var q = new URLSearchParams(location.search);
      q.set('f', state.filter);
      q.set('p', String(state.page));
      history.replaceState(null, '', location.pathname + '?' + q.toString());
    } catch (e) { /* file:// 下 replaceState 可能被拒，页面功能不受影响 */ }
  }

  /* ══════════════ 渲染 ══════════════ */
  function renderFilters() {
    var counts = {
      all: allItems.length,
      pick: allItems.filter(function (it) { return isFeatured(it.data); }).length,
      company: allItems.filter(function (it) { return it.kind === 'project'; }).length,
      work: allItems.filter(function (it) { return it.kind === 'work'; }).length,
    };
    document.querySelectorAll('.archive-filters button').forEach(function (btn) {
      var f = btn.getAttribute('data-filter');
      var on = f === state.filter;
      btn.classList.toggle('on', on);
      btn.setAttribute('aria-pressed', String(on));
      var slot = btn.querySelector('[data-count-for]');
      if (slot) slot.textContent = String(counts[f] || 0);
    });
    var totalEl = $('archiveTotal');
    if (totalEl) totalEl.textContent = String(allItems.length);
  }

  function renderGrid() {
    var grid = $('archiveGrid');
    var empty = $('archiveEmpty');
    var pager = $('archivePager');
    var countEl = $('archiveCount');
    if (!grid) return;

    filtered = allItems.filter(filterMatch);
    var pages = pageCount();
    if (state.page > pages) state.page = pages;
    if (state.page < 1) state.page = 1;

    var start = (state.page - 1) * PAGE_SIZE;
    var pageItems = filtered.slice(start, start + PAGE_SIZE);

    grid.innerHTML = pageItems.map(function (it) {
      return it.kind === 'project' ? projectCard(it.data, it.idx) : workCard(it.data);
    }).join('');

    var hasAny = filtered.length > 0;
    if (empty) empty.hidden = hasAny;
    if (pager) pager.hidden = !hasAny;

    if (countEl) {
      countEl.innerHTML = hasAny
        ? '共 <b>' + filtered.length + '</b> 项 · 当前第 <b>' + (start + 1) + '–' + (start + pageItems.length) + '</b> 项'
        : '共 <b>0</b> 项';
    }

    renderPager(pages);
    bindCards();
    /* 翻页 / 换筛选：滚动回筛选条下方，别让用户在一屏空白里找卡片 */
    swapHighlight(grid);
  }

  function renderPager(pages) {
    var pager = $('archivePager');
    if (!pager) return;
    if (filtered.length <= PAGE_SIZE) {      /* 一页放得下就不显示页码 */
      pager.innerHTML = '';
      pager.hidden = true;
      return;
    }
    pager.hidden = false;

    var html = '<button type="button" data-goto="' + (state.page - 1) + '"' + (state.page === 1 ? ' disabled' : '') + '>← 上一页</button>';

    /* 页码窗口：页数多时只渲染当前附近 5 个，首尾用省略号 */
    var win = 5;
    var startPage = Math.max(1, Math.min(state.page - Math.floor(win / 2), pages - win + 1));
    var endPage = Math.min(pages, startPage + win - 1);
    if (startPage > 1) {
      html += '<button type="button" data-goto="1">1</button>';
      if (startPage > 2) html += '<span class="pager-gap" aria-hidden="true">…</span>';
    }
    for (var i = startPage; i <= endPage; i++) {
      html += '<button type="button" data-goto="' + i + '"' + (i === state.page ? ' aria-current="page"' : '') + '>' + i + '</button>';
    }
    if (endPage < pages) {
      if (endPage < pages - 1) html += '<span class="pager-gap" aria-hidden="true">…</span>';
      html += '<button type="button" data-goto="' + pages + '">' + pages + '</button>';
    }
    html += '<button type="button" data-goto="' + (state.page + 1) + '"' + (state.page === pages ? ' disabled' : '') + '>下一页 →</button>';
    html += '<span class="pager-info">第 ' + state.page + ' / ' + pages + ' 页 · 全量 ' + filtered.length + ' 项</span>';

    pager.innerHTML = html;
  }

  function swapHighlight(grid) {
    grid.classList.add('is-swapping');
    requestAnimationFrame(function () {
      requestAnimationFrame(function () { grid.classList.remove('is-swapping'); });
    });
  }

  /* ══════════════ 交互绑定 ══════════════ */
  function bindCards() {
    var grid = $('archiveGrid');
    if (!grid) return;

    Array.prototype.forEach.call(grid.querySelectorAll('.proj-card[data-archive-proj]'), function (card) {
      var idx = parseInt(card.getAttribute('data-archive-proj'), 10);
      var p = projects[idx];
      if (!p) return;
      card.addEventListener('click', function (e) {
        if (e.target.closest && e.target.closest('a')) return;   /* 卡内外链自行跳转 */
        openModal(p);
      });
      card.addEventListener('keydown', function (e) {
        if (e.target === card && (e.key === 'Enter' || e.key === ' ')) {
          e.preventDefault();
          openModal(p);
        }
      });
    });

    /* 作品卡：整卡是案例页链接（.work-card-hit），键盘回车同样进案例页 */
    Array.prototype.forEach.call(grid.querySelectorAll('.proj-card[data-work-link]'), function (card) {
      var href = card.getAttribute('data-work-link');
      if (!href) return;
      card.addEventListener('keydown', function (e) {
        if (e.target !== card || (e.key !== 'Enter' && e.key !== ' ')) return;
        e.preventDefault();
        location.href = href;
      });
    });

    /* 封面图缺失（编号没有对应图片）→ 露出排版封面，不留破图 */
    Array.prototype.forEach.call(grid.querySelectorAll('.work-cover-img'), function (img) {
      img.addEventListener('error', function () {
        var box = img.closest ? img.closest('.work-cover') : null;
        if (box) box.classList.add('cover-img-error');
      }, { once: true });
    });
  }

  function bindControls() {
    var filters = $('archiveFilters');
    if (filters) {
      filters.addEventListener('click', function (e) {
        var btn = e.target.closest('button[data-filter]');
        if (!btn) return;
        var f = btn.getAttribute('data-filter');
        if (FILTERS.indexOf(f) < 0 || f === state.filter) return;
        state.filter = f;
        state.page = 1;
        syncUrl();
        renderFilters();
        renderGrid();
      });
    }

    var pager = $('archivePager');
    if (pager) {
      pager.addEventListener('click', function (e) {
        var btn = e.target.closest('button[data-goto]');
        if (!btn || btn.disabled) return;
        var page = parseInt(btn.getAttribute('data-goto'), 10);
        if (!page || page === state.page) return;
        if (page < 1 || page > pageCount()) return;
        state.page = page;
        syncUrl();
        renderGrid();
        scrollToBar();
      });
    }

    /* 键盘 ← → 翻页：输入框 / 弹窗内不抢键 */
    document.addEventListener('keydown', function (e) {
      if (e.defaultPrevented) return;
      var tag = (e.target && e.target.tagName) || '';
      if (/^(INPUT|TEXTAREA|SELECT)$/.test(tag) || (e.target && e.target.isContentEditable)) return;
      if (!$('projModal').hidden) return;
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      var pages = pageCount();
      if (pages <= 1) return;
      var next = state.page + (e.key === 'ArrowRight' ? 1 : -1);
      if (next < 1 || next > pages) return;
      e.preventDefault();
      state.page = next;
      syncUrl();
      renderGrid();
      scrollToBar();
    });
  }

  function scrollToBar() {
    var bar = document.querySelector('.archive-bar');
    if (!bar) return;
    var reduce = false;
    try { reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) {}
    var top = bar.getBoundingClientRect().top + window.scrollY - TOPBAR_OFFSET;
    window.scrollTo({ top: top, behavior: reduce ? 'auto' : 'smooth' });
  }

  /* ══════════════ 项目详情模态框（与首页同一套字段） ══════════════ */
  var modal = $('projModal');
  var modalImg = $('modalImg');
  var modalVideo = $('modalVideo');
  var videoPlay = $('videoPlay');
  var videoDur = $('videoDur');
  var lastFocused = null;

  function resetVideo() {
    if (modalVideo) {
      try { modalVideo.pause(); } catch (e) {}
      modalVideo.removeAttribute('src');
      try { modalVideo.load(); } catch (e) {}
      modalVideo.hidden = true;
    }
    if (modalImg) modalImg.hidden = false;
    if (videoPlay) videoPlay.hidden = true;
  }

  function openModal(p) {
    if (!modal || !p) return;
    resetVideo();
    modalImg.src = p.img;
    modalImg.alt = (p.modalTitle || p.title) + ' 项目封面';
    $('modalNo').textContent = p.no || '';
    $('modalBadge').textContent = p.badge || '';
    $('modalBadge').className = 'tag ' + (p.badgeCls || 'tag-orange');
    $('modalYear').textContent = p.yearDetail || p.year || '';
    $('modalTitle').textContent = p.modalTitle || p.title || '';
    $('modalDesc').textContent = p.modalDesc || p.desc || '';
    $('modalPoints').innerHTML = (p.points || []).map(function (t) { return '<li>' + t + '</li>'; }).join('');
    $('modalStack').textContent = p.stack || '';

    var link = $('modalLink');
    if (link) {
      if (p.url) {
        link.href = p.url;
        link.hidden = false;
        link.setAttribute('aria-label', '打开 ' + (p.modalTitle || p.title) + ' 线上产品');
      } else {
        link.hidden = true;
        link.removeAttribute('href');
      }
    }
    var note = $('modalNote');
    if (note) {
      note.textContent = p.url ? '' : (p.note || '');
      note.hidden = !note.textContent;
    }
    $('modalStats').innerHTML = (p.stats || []).map(function (st) {
      return '<div><strong>' + esc(st.v) + '</strong><span>' + esc(st.s) + '</span></div>';
    }).join('');

    /* 实战演示视频：有 video 字段才启用（插画封面 + 播放按钮，preload=none 零流量） */
    if (p.video && p.video.src && modalVideo && videoPlay) {
      modalVideo.src = p.video.src;
      modalVideo.poster = p.video.poster || p.img;
      modalVideo.setAttribute('aria-label', (p.modalTitle || p.title) + ' 实战演示视频');
      videoPlay.setAttribute('aria-label', '播放' + (p.modalTitle || p.title) + '实战演示视频');
      videoDur.textContent = p.video.duration ? '· ' + p.video.duration : '';
      videoPlay.hidden = false;
    }

    lastFocused = document.activeElement;
    modal.hidden = false;
    document.body.style.overflow = 'hidden';
    var closeBtn = modal.querySelector('.modal-close');
    if (closeBtn) closeBtn.focus();
  }

  function closeModal() {
    if (!modal || modal.hidden) return;
    resetVideo();
    modal.hidden = true;
    document.body.style.overflow = '';
    if (lastFocused && lastFocused.focus) lastFocused.focus();
  }

  function bindModal() {
    if (!modal) return;
    if (videoPlay) {
      videoPlay.addEventListener('click', function () {
        if (!modalVideo || !modalVideo.getAttribute('src')) return;
        modalImg.hidden = true;
        videoPlay.hidden = true;
        modalVideo.hidden = false;
        var pr = modalVideo.play();
        if (pr && pr.catch) pr.catch(function () { /* 自动播放被拦截时原生控件仍可点 */ });
      });
    }
    modal.addEventListener('click', function (e) {
      if (e.target.hasAttribute('data-close') || (e.target.closest && e.target.closest('[data-close]'))) closeModal();
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && !modal.hidden) closeModal();
    });
  }

  /* ══════════════ 启动 ══════════════ */
  readUrl();
  loadData().then(function (d) {
    if (!d) throw new Error('数据为空');
    projects = d.projects || [];
    allItems = buildItems(d);
    if (!allItems.length) {
      var grid = $('archiveGrid');
      if (grid) grid.innerHTML = '<p class="archive-empty">没有读到项目数据，请强制刷新（⌘/Ctrl + Shift + R）。</p>';
      return;
    }
    renderFilters();
    var pageBefore = state.page;
    renderGrid();
    /* 深链里的页码越界（?f=pick&p=9）会被钳到末页：把规范化后的页码写回地址栏，
       刷新 / 转发时不会又跳回空白页 */
    if (state.page !== pageBefore) syncUrl();
    bindControls();
    bindModal();
  }).catch(function (err) {
    try { console.error('[projects-archive] 数据加载失败：' + (err && err.message || '未知原因')); } catch (e) {}
    var grid = $('archiveGrid');
    if (grid) {
      grid.innerHTML = '<p class="archive-empty">数据未能加载 —— 请按 ⌘/Ctrl + Shift + R 强制刷新；若仍空白，说明 data/site-data.js 没随页面发布。</p>';
    }
    var countEl = $('archiveCount');
    if (countEl) countEl.textContent = '数据加载失败';
  });

})();