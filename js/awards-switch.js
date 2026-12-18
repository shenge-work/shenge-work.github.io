/* ════════════════════════════════════════════════════════════
   获奖证书板块开关：默认关闭（隐藏），后台「模型与提示词 → 获奖证书板块」可开启/关闭。
   - 公开站只读 /api/awards；拿不到配置一律按关闭处理（默认不显示）。
   - 关闭时 main.js 的 setAwardsVisible(false) 隐藏板块与导航项，并重排导航 / SEC 编号。
   - 线路规则与 main.js / objective-switch.js 一致：
     localhost 走同源；github.io 走 pages.dev；自定义域先同源再回退 pages.dev。
   ════════════════════════════════════════════════════════════ */
(function () {
  'use strict';

  function cloudBases() {
    var host = location.hostname || '';
    if (/^(localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\])$/.test(host)) return [''];
    if (/\.github\.io$/i.test(host)) return ['https://shenge-work.pages.dev'];
    return ['', 'https://shenge-work.pages.dev'];
  }

  function apply(visible) {
    if (typeof window.setAwardsVisible === 'function') {
      window.setAwardsVisible(visible === true);
    }
  }

  function load() {
    var bases = cloudBases();
    (function next(i) {
      if (i >= bases.length) { apply(false); return; }
      fetch(new URL(bases[i] + '/api/awards', location.href).href, { credentials: 'omit' }).then(function (r) {
        var ct = r.headers.get('content-type') || '';
        if (!r.ok || ct.indexOf('application/json') < 0) return next(i + 1);
        return r.json().then(function (d) {
          if (d && d.ok) apply(d.visible === true);
          else next(i + 1);
        }, function () { next(i + 1); });
      }, function () { next(i + 1); });
    })(0);
  }

  load();
})();
