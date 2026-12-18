/* ════════════════════════════════════════════════════════════════════
   js/material-lock.js · 隐私材料「暗号加密」适配层（业务配置）
   ────────────────────────────────────────────────────────────────────
   把离职证明 / 学历证明 / 投递附件等隐私材料，从「申请→邮件审批」
   切换为「输暗号即解锁」的轻量门槛。锁的校验 / 渲染 / 解锁 UI 委托
   给 js/crypto-lock.js（底层通用能力）；本层只负责：

     ① 声明材料锁（title / lead / 暗号 / 挂载点）；
     ② 暗号解锁成功后，调 /api/crypto-unlock 换取签名资产链接；
     ③ 把真实材料渲染到占位区（离职证明图等）。

   与旧 secure-access 的关系：
     本层只替换「谁来批准」这一步（暗号替代人工审批），
     取流 / 签名 / 续签 / 限流 / 设备绑定仍走原有 /api/secure-asset，
     安全模型不变。旧 js/secure-access.js 保留未删，可随时切回。

   声明式挂载（供 company-profile / resume 等复用）：
     <div data-material-lock="company-material:comein"
          data-mat-title="任职佐证材料"
          data-mat-lead="输入暗号解锁查看。"
          data-mat-items='[{"label":"离职证明","issuer":"…"}]'></div>
   ──────────────────────────────────────────────────────────────────── */
(function () {
  'use strict';

  if (!window.CryptoLock) return;

  /* 材料类局部暗号（与后端 functions/lib/crypto-keys.js 的 'material' 对齐） */
  var MATERIAL_KEYS = [
    '2c458ddba735d107dd682c014e9c35ab805a54c05993ebf5b37704d356330636' // 看看我的证明材料
  ];

  /* 全局暗号（开所有锁，含藏私锁与材料锁） */
  var GLOBAL_KEYS = [
    '58cbc07ba2d73e6be918dbdcc9b125183a5c840874b1ebf7feffbbc63872b66b' // 请你喝杯咖啡，聊聊 agent
  ];

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  /* API base：与 secure-access.js 同策略 */
  function apiBases() {
    var host = location.hostname || '';
    if (/^(localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\])$/.test(host)) return [''];
    if (/\.github\.io$/i.test(host)) return ['https://shenge-work.pages.dev'];
    return ['', 'https://shenge-work.pages.dev'];
  }

  function deviceId() {
    try {
      var key = 'wall_device_id';
      var id = localStorage.getItem(key);
      if (!id) {
        id = (window.crypto && typeof window.crypto.randomUUID === 'function')
          ? window.crypto.randomUUID()
          : 'd' + Date.now().toString(36) + Math.random().toString(36).slice(2);
        localStorage.setItem(key, id);
      }
      return /^[A-Za-z0-9_-]{8,64}$/.test(id) ? id : '';
    } catch (e) { return ''; }
  }

  /* 用已校验通过的暗号哈希，向服务端换取签名资产链接 */
  function fetchAssets(resource, hash) {
    var payload = { hash: hash, resource: resource };
    var headers = { 'Content-Type': 'application/json', 'Accept': 'application/json' };
    var did = deviceId();
    if (did) headers['X-Device-Id'] = did;

    var bases = apiBases();
    function next(i) {
      if (i >= bases.length) return Promise.reject(new Error('network'));
      return fetch(new URL(bases[i] + '/api/crypto-unlock', location.href).href, {
        method: 'POST', headers: headers, credentials: 'omit', body: JSON.stringify(payload)
      }).then(function (r) {
        var ct = r.headers.get('content-type') || '';
        if (ct.indexOf('application/json') < 0) {
          if (i + 1 < bases.length) return next(i + 1);
          throw new Error('not_json');
        }
        return r.json().then(function (d) {
          if (d && d.ok) return d;
          if (i + 1 < bases.length) return next(i + 1);
          throw new Error(d && d.error ? d.error : 'failed');
        });
      }, function () { return next(i + 1); });
    }
    return next(0);
  }

  /* 渲染材料卡片（图片类：离职证明等） */
  function renderAssetCards(assets) {
    var grid = document.createElement('div');
    grid.className = 'mat-grid';
    grid.innerHTML = (assets || []).length
      ? (assets || []).map(function (a) {
          return '<figure class="mat-card">' +
            '<img class="mat-img" src="' + esc(a.url) + '" alt="' + esc(a.label || '材料') + '" loading="lazy">' +
            '<figcaption><b>' + esc(a.label || '材料') + '</b>' +
            (a.issuer ? '<span>' + esc(a.issuer) + '</span>' : '') +
            (a.date ? '<span>出具日期 ' + esc(a.date) + '</span>' : '') +
            '</figcaption></figure>';
        }).join('')
      : '<p class="mat-empty">该材料暂无已归档文件，本人补充后重新打开本页即可查看。</p>';
    return grid;
  }

  function renderError(msg) {
    var p = document.createElement('p');
    p.className = 'mat-error';
    p.textContent = msg || '材料解锁失败，请稍后重试。';
    return p;
  }

  /* 挂载单个材料锁 */
  function mountMaterial(host, def) {
    var resource = def.resource;
    var lockId = 'material:' + resource;

    CryptoLock.register({
      id: lockId,
      title: def.title || '加密材料',
      lead: def.lead || '这部分材料默认加锁，输入暗号口令解锁查看。',
      foot: '仅对当次会话有效 · 关闭本页即重新上锁',
      localKeys: MATERIAL_KEYS,
      storage: 'session',
      findBox: function () { return host; },
      onUnlock: function (hash) {
        /* 解锁成功：原址清空占位 → 换资产 → 渲染 */
        host.innerHTML = '';
        var loading = document.createElement('div');
        loading.className = 'mat-loading';
        loading.textContent = '正在解锁材料…';
        host.appendChild(loading);

        fetchAssets(resource, hash).then(function (d) {
          host.innerHTML = '';
          host.appendChild(renderAssetCards(d.assets || []));
        }).catch(function (err) {
          host.innerHTML = '';
          host.appendChild(renderError(err && err.message === 'bad_key'
            ? '暗号校验未通过，请重新解锁。'
            : '材料解锁失败，请稍后重试。'));
        });
      }
    });
  }

  /* 扫描 [data-material-lock] 并挂载（供 company-profile / resume 调用） */
  function mountAll(root) {
    var scope = root || document;
    var nodes = scope.querySelectorAll('[data-material-lock]');
    Array.prototype.forEach.call(nodes, function (host) {
      if (host.dataset.matMounted) return;
      host.dataset.matMounted = '1';
      var resource = String(host.getAttribute('data-material-lock') || '').trim();
      if (!resource) return;
      var items = [];
      try {
        var raw = JSON.parse(host.getAttribute('data-mat-items') || '[]');
        if (Object.prototype.toString.call(raw) === '[object Array]') items = raw;
      } catch (e) {}
      mountMaterial(host, {
        resource: resource,
        title: host.getAttribute('data-mat-title') || '加密材料',
        lead: host.getAttribute('data-mat-lead') || '',
        items: items,
      });
    });
  }

  /* 供其它适配层（学历核验等）复用的底层函数 */
  window.MaterialLock = {
    mountAll: mountAll,
    fetchAssets: fetchAssets,
    deviceId: deviceId,
    esc: esc,
    MATERIAL_KEYS: MATERIAL_KEYS,
    GLOBAL_KEYS: GLOBAL_KEYS,
  };
})();
