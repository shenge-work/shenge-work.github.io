/* 手机号验证揭示（主页 / 简历页共用）
   ──────────────────────────────────────────────────────────────
   公开页面只渲染掩码 180 **** 4605；点「验证揭示」弹 Turnstile，
   通过后 POST /api/reveal-phone 换真号，仅在当前页面内存 / DOM 生效。
   刷新页面回到掩码——真号从不写进公开 HTML 或数据接口。

   简历页不再单独放「下载 PDF」按钮：底部「保存/打印为 PDF」的打印
   对话框已能另存 PDF；/api/resume-pdf 与短期票据接口保留备用。 */
(function () {
  'use strict';
  var SITEKEY = '0x4AAAAAAGHnx0m992aGGpUJ';
  var done = false;
  var busy = false;
  var widget = null;
  var pendingBox = null;
  /* 打印导出等场景需要「确保号码已揭示」：调用方 await 这个 Promise，
     已揭示立即 resolve；否则打开 Turnstile 浮层，验证成功才 resolve。 */
  var pendingResolve = null;
  var pendingReject = null;

  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }

  function ensureScript() {
    if (window.turnstile && typeof window.turnstile.render === 'function') return Promise.resolve();
    if ($('script[data-cp-ts]')) return waitReady();
    var s = document.createElement('script');
    s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
    s.async = true; s.defer = true;
    s.setAttribute('data-cp-ts', '1');
    document.head.appendChild(s);
    return waitReady();
  }

  function waitReady() {
    return new Promise(function (resolve, reject) {
      var n = 0;
      (function tick() {
        if (window.turnstile && typeof window.turnstile.render === 'function') return resolve();
        if (++n > 60) return reject(new Error('turnstile timeout'));
        setTimeout(tick, 200);
      })();
    });
  }

  function addButtons() {
    $$('[data-cp-phone-mask]').forEach(function (span) {
      if (span.querySelector('[data-cp-reveal]') || span.parentNode.querySelector('[data-cp-reveal]')) return;
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'cp-reveal-btn';
      btn.setAttribute('data-cp-reveal', '1');
      btn.textContent = '验证揭示号码';
      btn.title = '通过人机校验后查看完整手机号';
      span.parentNode.insertBefore(btn, span.nextSibling);
    });
  }

  function showRevealed(data) {
    done = true;
    $$('[data-cp-phone-mask]').forEach(function (span) {
      span.textContent = data.display;
      span.setAttribute('data-cp-phone-revealed', '1');
    });
    $$('[data-cp-reveal]').forEach(function (b) { b.remove(); });
    /* 联系卡是可点的 <a>：揭示后补上真号拨号链接 */
    $$('[data-cp-phone-card]').forEach(function (card) {
      card.setAttribute('href', data.tel);
    });
    var box = $('#phoneTurnstile');
    if (box) { box.hidden = true; box.innerHTML = ''; }
  }

  function settle(resolve, reject, err) {
    pendingResolve = null;
    pendingReject = null;
    if (err) { if (reject) reject(err); }
    else if (resolve) resolve();
  }

  function onToken(token) {
    if (busy || done || !token) return;
    busy = true;
    var btn = pendingBox && pendingBox.__cpBtn;
    if (btn) btn.textContent = '验证中…';
    fetch('/api/reveal-phone', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ turnstileToken: token }),
    })
      .then(function (r) { return r.json().then(function (d) { return { status: r.status, data: d }; }); })
      .then(function (res) {
        if (res.status === 200 && res.data && res.data.ok) {
          showRevealed(res.data.data || res.data);
          settle(pendingResolve, pendingReject, null);
          return;
        }
        throw new Error((res.data && res.data.message) || '校验失败');
      })
      .catch(function (err) {
        if (btn) btn.textContent = '验证揭示号码';
        if (window.turnstile && widget != null) {
          try { window.turnstile.reset(widget); } catch (e) {}
        }
        try { console.warn('[phone-reveal]', err && err.message); } catch (e) {}
        settle(pendingResolve, pendingReject, err);
        alert('验证未通过：' + ((err && err.message) || '请重试'));
      })
      .then(function () { busy = false; });
  }

  function openChallenge(btn) {
    if (done || busy) return;
    var box = $('#phoneTurnstile');
    if (!box) return;
    pendingBox = box;
    box.__cpBtn = btn;
    if (btn) btn.textContent = '请在下方完成验证…';
    box.hidden = false;
    ensureScript().then(function () {
      if (widget != null) { try { window.turnstile.reset(widget); } catch (e) {} return; }
      widget = window.turnstile.render(box, {
        sitekey: SITEKEY,
        theme: 'light',
        size: 'normal',
        callback: onToken,
        'expired-callback': function () {},
        'error-callback': function () {
          box.hidden = true;
          if (btn) btn.textContent = '验证揭示号码';
          settle(pendingResolve, pendingReject, new Error('验证组件异常，请重试'));
        },
      });
    }).catch(function () {
      box.hidden = true;
      if (btn) btn.textContent = '验证揭示号码';
      settle(pendingResolve, pendingReject, new Error('校验组件加载失败，请稍后重试'));
      alert('校验组件加载失败，请稍后重试');
    });
  }

  /* 打印导出等场景：确保号码已揭示（已揭示立即成功；否则打开验证浮层等待） */
  function ensureRevealed() {
    if (done && document.querySelector('[data-cp-phone-revealed]')) return Promise.resolve();
    return new Promise(function (resolve, reject) {
      /* 已有等待中的验证，直接复用，不重复弹浮层 */
      if (pendingResolve) { reject(new Error('请先完成当前号码验证')); return; }
      pendingResolve = resolve;
      pendingReject = reject;
      /* 没有显式按钮时（如打印流程），找一个现有揭示按钮作为浮层的挂靠提示；
         若页面尚未挂载按钮，则直接打开浮层（openChallenge 已兼容 btn 为空） */
      var btn = $('[data-cp-reveal]');
      openChallenge(btn || null);
    });
  }

  window.PhoneReveal = { ensureRevealed: ensureRevealed, isRevealed: function () { return done; } };

  function mount() {
    if (!document.querySelector('[data-cp-phone-mask]')) return;
    if (!$('#phoneTurnstile')) {
      var box = document.createElement('div');
      box.id = 'phoneTurnstile';
      box.className = 'cp-phone-turnstile';
      box.hidden = true;
      document.body.appendChild(box);
    }
    addButtons();
    document.addEventListener('click', function (ev) {
      var btn = ev.target.closest && ev.target.closest('[data-cp-reveal]');
      if (btn) { ev.preventDefault(); openChallenge(btn); }
    });
    /* 主页联系卡片由 main.js 异步重渲染，按钮要跟着补 */
    if (window.MutationObserver) {
      new MutationObserver(function () { if (!done) addButtons(); })
        .observe(document.body, { childList: true, subtree: true });
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount);
  else mount();
})();
