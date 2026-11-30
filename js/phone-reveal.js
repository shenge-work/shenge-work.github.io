/* 手机号验证揭示（主页 / 简历页共用）
   ──────────────────────────────────────────────────────────────
   公开页面只渲染掩码 180 **** 4605；点「验证揭示」弹 Turnstile，
   通过后 POST /api/reveal-phone 换真号，仅在当前页面内存 / DOM 生效。
   刷新页面回到掩码——真号从不写进公开 HTML 或数据接口。 */
(function () {
  'use strict';
  var SITEKEY = '0x4AAAAAAGHnx0m992aGGpUJ';
  var done = false;
  var busy = false;
  var widget = null;
  var pendingBox = null;
  var pdfTicket = '';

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
    pdfTicket = data.pdfTicket || '';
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
    btn.textContent = '请在下方完成验证…';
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
          btn.textContent = '验证揭示号码';
        },
      });
    }).catch(function () {
      box.hidden = true;
      btn.textContent = '验证揭示号码';
      alert('校验组件加载失败，请稍后重试');
    });
  }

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

  /* 简历 PDF 下载：必须先在本页通过同一轮 Turnstile 揭示，拿到短期票据。
     没有票据就不发请求，避免把明文 PDF 下载接口暴露给脚本。 */
  window.CP_RESUME_PDF = function () {
    if (!done || !pdfTicket) {
      alert('请先完成人机校验、揭示联系方式后再下载简历');
      var first = $('[data-cp-reveal]');
      if (first) { first.scrollIntoView({ behavior: 'smooth', block: 'center' }); first.focus(); }
      return;
    }
    var a = document.createElement('a');
    a.href = '/api/resume-pdf?ticket=' + encodeURIComponent(pdfTicket);
    a.download = '陈培胜-简历-2026.pdf';
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount);
  else mount();
})();
