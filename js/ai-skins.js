/* ════════════════════════════════════════════════════════════
   数字分身角色舞台 · 皮肤切换系统
   --------------------------------------------------------------
   设计原则：
   1) 不碰 js/main.js 的问答逻辑 —— 单击角色等价于点原有 #aiFab，
      状态联动靠 MutationObserver 观察面板与打字气泡。
   2) 皮肤统一契约 create(host) -> { setState(s), destroy() }，
      状态 s ∈ idle | thinking | answer | greet。
   3) 3D 皮肤用本地 GLB + 按需加载的 model-viewer；2D 皮肤全部内联 SVG，
      无外部依赖、随站点主题变量换色，离线可跑。
   ════════════════════════════════════════════════════════════ */
(function () {
  'use strict';

  var BASE = 'assets/skins/';
  var STORE = 'cpai_skin_v2';
  /* 性别切换模式：男女两套形象由隐藏按钮统一切换，不开放Public皮肤菜单 */
  var GENDER_SWITCH_ONLY = true;
  /* 旧版 key 作废：清掉 2D 默认的残留，让所有访问者统一落到 3D 默认 */
  try { localStorage.removeItem('cpai_skin_v1'); } catch (e) {}
  var aiFab = document.getElementById('aiFab');
  var aiPanel = document.getElementById('aiPanel');
  var aiBody = document.getElementById('aiBody');
  if (!aiFab || !aiPanel) return;

  /* ─────────────── SVG 角色素材（内联，零请求） ─────────────── */

  var SVG_CPBOT =
    '<svg class="ai-sk-svg" viewBox="0 0 120 150" aria-hidden="true">' +
    '<ellipse cx="60" cy="141" rx="34" ry="5" style="fill:rgba(var(--ink-rgb),.18)"/>' +
    '<g class="sk-breathe">' +
      '<g class="sk-cpbot-antenna"><path class="sk-line" d="M60 34V19"/><circle cx="60" cy="15" r="5" class="sk-orange sk-line"/></g>' +
      '<rect x="18" y="48" width="7" height="18" class="sk-ink"/><rect x="95" y="48" width="7" height="18" class="sk-ink"/>' +
      '<rect x="24" y="32" width="72" height="56" rx="6" class="sk-card sk-line"/>' +
      '<rect x="31" y="39" width="58" height="40" rx="3" class="sk-blue"/>' +
      '<g class="sk-cpbot-eyes">' +
        '<rect x="42" y="50" width="10" height="14" rx="2" class="sk-white sk-blink"/>' +
        '<rect x="68" y="50" width="10" height="14" rx="2" class="sk-white sk-blink"/>' +
      '</g>' +
      '<path d="M50 69Q60 75 70 69" style="fill:none;stroke:#fff;stroke-width:2;stroke-linecap:round"/>' +
      '<rect x="34" y="88" width="52" height="42" rx="4" class="sk-card sk-line"/>' +
      '<rect x="42" y="96" width="36" height="17" class="sk-paper sk-line-thin"/>' +
      '<text x="60" y="108" text-anchor="middle" class="sk-ink" style="font:700 9px monospace;letter-spacing:.06em">AI.ME</text>' +
      '<circle cx="76" cy="121" r="4" class="sk-green sk-cpbot-lamp"/>' +
      '<path class="sk-line" d="M45 130v10M75 130v10"/>' +
    '</g></svg>';

  var SVG_CAT =
    '<svg class="ai-sk-svg" viewBox="0 0 120 150" aria-hidden="true">' +
    '<ellipse cx="60" cy="141" rx="36" ry="5" style="fill:rgba(var(--ink-rgb),.18)"/>' +
    '<g class="sk-breathe">' +
      '<g class="sk-cat-tail">' +
        '<path d="M88 118Q113 116 109 94Q107 82 98 88" style="fill:none;stroke:var(--ink);stroke-width:13;stroke-linecap:round"/>' +
        '<path d="M88 118Q113 116 109 94Q107 82 98 88" style="fill:none;stroke:var(--orange);stroke-width:7;stroke-linecap:round"/>' +
      '</g>' +
      '<rect x="34" y="90" width="52" height="45" rx="20" class="sk-card sk-line"/>' +
      '<g class="sk-cat-paw"><rect x="44" y="118" width="14" height="15" rx="7" class="sk-card sk-line"/>' +
      '<rect x="64" y="118" width="14" height="15" rx="7" class="sk-card sk-line"/></g>' +
      '<rect x="34" y="94" width="52" height="9" rx="4" class="sk-orange sk-line-thin"/>' +
      '<circle cx="60" cy="100" r="4" class="sk-blue sk-line-thin"/>' +
      '<g class="sk-cat-head">' +
        '<path class="sk-card sk-line sk-cat-ear" d="M34 58L32 34L52 48Z"/>' +
        '<path class="sk-card sk-line sk-cat-ear" d="M86 58L88 34L68 48Z"/>' +
        '<path d="M38 40L36 51L46 47Z" class="sk-orange"/><path d="M82 40L84 51L74 47Z" class="sk-orange"/>' +
        '<rect x="30" y="48" width="60" height="48" rx="20" class="sk-card sk-line"/>' +
        '<g class="sk-blink"><ellipse cx="47" cy="69" rx="6" ry="8" class="sk-ink"/>' +
        '<ellipse cx="73" cy="69" rx="6" ry="8" class="sk-ink"/></g>' +
        '<circle cx="49" cy="66" r="2" class="sk-white"/><circle cx="75" cy="66" r="2" class="sk-white"/>' +
        '<path d="M57 79L60 82L63 79Z" class="sk-orange"/>' +
        '<path d="M60 82v3M60 85q-5 5-9 1M60 85q5 5 9 1" class="sk-line-thin"/>' +
        '<path d="M32 76l-12-3M32 82l-12 3M88 76l12-3M88 82l12 3" class="sk-line-thin"/>' +
      '</g>' +
    '</g></svg>';

  var SVG_L2D =
    '<svg class="ai-sk-svg sk-l2d" viewBox="0 0 120 150" aria-hidden="true">' +
    '<ellipse cx="60" cy="141" rx="34" ry="5" style="fill:rgba(var(--ink-rgb),.18)"/>' +
    '<g class="sk-l2d-layer" data-depth="0.35">' +
      '<path d="M26 60Q20 18 60 16Q100 18 94 60L92 108Q88 124 60 124Q32 124 28 108Z" class="sk-ink"/>' +
    '</g>' +
    '<g class="sk-l2d-layer" data-depth="0.55">' +
      '<g class="sk-l2d-body">' +
        '<path d="M32 108Q60 98 88 108L94 140H26Z" class="sk-blue sk-line"/>' +
        '<path d="M52 104L60 116L68 104" class="sk-card sk-line-thin"/>' +
        '<path d="M60 116v22" class="sk-line-thin" style="stroke:var(--orange)"/>' +
        '<rect x="46" y="126" width="28" height="10" class="sk-card sk-line-thin"/>' +
        '<text x="60" y="134" text-anchor="middle" class="sk-ink" style="font:700 7px monospace">ARCHIVE</text>' +
      '</g>' +
    '</g>' +
    '<g class="sk-l2d-layer" data-depth="0.8">' +
      '<rect x="36" y="40" width="48" height="56" rx="18" class="sk-card sk-line"/>' +
      '<path d="M32 52Q60 34 88 52Q86 40 60 36Q34 40 32 52Z" class="sk-ink sk-l2d-hair"/>' +
      '<path d="M30 50Q36 26 60 26Q84 26 90 50L84 46Q60 34 36 46Z" class="sk-ink"/>' +
      '<g class="sk-blink"><ellipse cx="48" cy="66" rx="4.5" ry="6" class="sk-ink"/>' +
      '<ellipse cx="72" cy="66" rx="4.5" ry="6" class="sk-ink"/></g>' +
      '<circle cx="49.5" cy="64" r="1.6" class="sk-white"/><circle cx="73.5" cy="64" r="1.6" class="sk-white"/>' +
      '<circle cx="48" cy="66" r="10" class="sk-line-thin"/><circle cx="72" cy="66" r="10" class="sk-line-thin"/>' +
      '<path d="M58 66h4" class="sk-line-thin"/>' +
      '<path d="M55 82q5 5 10 0" class="sk-line-thin sk-l2d-mouth"/>' +
      '<circle cx="38" cy="76" r="4" class="sk-orange" style="opacity:.55"/>' +
      '<circle cx="82" cy="76" r="4" class="sk-orange" style="opacity:.55"/>' +
    '</g></svg>';

  var SVG_PET =
    '<svg class="ai-sk-svg" viewBox="0 0 60 60" aria-hidden="true">' +
    '<g class="sk-pet-body">' +
      '<rect x="8" y="12" width="44" height="38" rx="12" class="sk-card sk-line"/>' +
      '<rect x="13" y="17" width="34" height="20" rx="8" class="sk-blue"/>' +
      '<g class="sk-blink"><circle cx="22" cy="27" r="3.6" class="sk-white"/>' +
      '<circle cx="38" cy="27" r="3.6" class="sk-white"/></g>' +
      '<circle cx="22" cy="27" r="1.7" class="sk-ink"/><circle cx="38" cy="27" r="1.7" class="sk-ink"/>' +
      '<path d="M26 40q4 4 8 0" class="sk-line-thin"/>' +
      '<path class="sk-pet-arm sk-line" d="M50 30q9-2 8-10"/>' +
      '<path class="sk-line" d="M18 50v6M42 50v6"/>' +
      '<rect x="15" y="9" width="30" height="5" rx="2" class="sk-orange"/>' +
    '</g></svg>';

  var SVG_MASCOT =
    '<svg class="ai-sk-svg" viewBox="0 0 120 150" aria-hidden="true">' +
    '<ellipse cx="60" cy="141" rx="34" ry="5" style="fill:rgba(var(--ink-rgb),.18)"/>' +
    '<g class="sk-breathe">' +
      '<circle cx="60" cy="76" r="48" class="sk-line-thin sk-mascot-ring" style="stroke-dasharray:7 9;stroke:var(--blue)"/>' +
      '<g class="sk-mascot-core">' +
        '<path d="M60 30L96 76L60 122L24 76Z" class="sk-blue sk-line"/>' +
        '<path d="M60 42L86 76L60 110L34 76Z" class="sk-card sk-line-thin"/>' +
        '<g class="sk-blink"><rect x="46" y="66" width="9" height="13" rx="3" class="sk-ink"/>' +
        '<rect x="65" y="66" width="9" height="13" rx="3" class="sk-ink"/></g>' +
        '<path d="M52 90q8 7 16 0" class="sk-line-thin"/>' +
        '<path d="M60 30V18" class="sk-line"/><circle cx="60" cy="15" r="5" class="sk-orange sk-line"/>' +
        '<text x="60" y="80" text-anchor="middle" style="font:700 8px monospace;fill:var(--ink);opacity:.35">PS</text>' +
      '</g>' +
    '</g></svg>';

  var SVG_TALK =
    '<svg class="ai-sk-svg" viewBox="0 0 120 150" aria-hidden="true">' +
    '<ellipse cx="60" cy="141" rx="34" ry="5" style="fill:rgba(var(--ink-rgb),.18)"/>' +
    '<g class="sk-breathe">' +
      '<path d="M22 140q4-30 38-30t38 30Z" class="sk-blue sk-line"/>' +
      '<path d="M52 110l8 12 8-12" class="sk-card sk-line-thin"/>' +
      '<rect x="36" y="32" width="48" height="62" rx="22" class="sk-card sk-line"/>' +
      '<path d="M34 50Q36 22 60 22Q84 22 86 50L80 42Q60 30 40 42Z" class="sk-ink"/>' +
      '<g class="sk-blink"><ellipse cx="48" cy="62" rx="4" ry="5.5" class="sk-ink"/>' +
      '<ellipse cx="72" cy="62" rx="4" ry="5.5" class="sk-ink"/></g>' +
      '<ellipse cx="60" cy="80" rx="7" ry="4" class="sk-ink sk-talk-mouth"/>' +
      '<circle cx="38" cy="72" r="4" class="sk-orange" style="opacity:.5"/>' +
      '<circle cx="82" cy="72" r="4" class="sk-orange" style="opacity:.5"/>' +
      '<g transform="translate(90 66)">' +
        '<rect class="sk-wave-bar sk-orange" x="0" y="4" width="4" height="16" rx="2"/>' +
        '<rect class="sk-wave-bar sk-blue" x="7" y="0" width="4" height="20" rx="2"/>' +
        '<rect class="sk-wave-bar sk-orange" x="14" y="6" width="4" height="14" rx="2"/>' +
        '<rect class="sk-wave-bar sk-blue" x="21" y="2" width="4" height="18" rx="2"/>' +
      '</g>' +
    '</g></svg>';

  /* ─────────────── 3D 皮肤工厂 ─────────────── */

  var mvPromise = null;
  /* 动态 import 必须用绝对 URL：classic script 里的裸相对 specifier 在部分浏览器会解析失败 */
  var MV_URL = new URL(BASE + 'vendor/model-viewer.min.js', document.baseURI).href;
  function ensureModelViewer() {
    if (window.customElements && customElements.get('model-viewer')) return Promise.resolve();
    if (mvPromise) return mvPromise;
    var loaded = import(MV_URL).then(function () {
      return customElements.whenDefined('model-viewer');
    });
    var guard = new Promise(function (_, reject) {
      setTimeout(function () { reject(new Error('model-viewer timeout')); }, 12000);
    });
    mvPromise = Promise.race([loaded, guard]).catch(function (e) {
      mvPromise = null;
      throw e;
    });
    return mvPromise;
  }

  function fallback3D(hostEl, msg) {
    hostEl.innerHTML = SVG_CPBOT;
    hostEl.setAttribute('data-fallback', msg);
    signalReady(hostEl);
    armHint();
  }

  /* 整块就绪信号：舞台在真正有东西可画之前一律隐藏（is-booting），
     model-viewer 的 load / 3D 降级 / 2D 皮肤同步创建完成后各回调一次。
     以前占位、入口标签、模型各自到货各自显示，右下角一块内容分批冒出来。 */
  function signalReady(hostEl) {
    var cb = hostEl && hostEl.__onSkinReady;
    if (typeof cb !== 'function') return;
    hostEl.__onSkinReady = null;
    try { cb(); } catch (e) {}
  }

  function create3D(cfg) {
    return function (host) {
      var disposed = false, booted = false, mv = null;
      var motion = window.matchMedia('(prefers-reduced-motion: reduce)');
      var wide = window.matchMedia('(min-width: 900px)');
      var state = 'idle', pose = 'boot', interrupted = false;
      var sitTimer = null, greetGuard = null;
      host.setAttribute('data-skin-3d', '1');
      host.innerHTML = '<div class="ai-mv-loading">' + SVG_CPBOT + '</div>';

      function hasAnim(name) {
        return !!(name && mv && mv.availableAnimations.indexOf(name) >= 0);
      }

      function clearTimers() {
        clearTimeout(sitTimer);
        clearTimeout(greetGuard);
      }

      /* 仅兜底丢失的 finished；卡顿时剪辑还在向前播放就按剩余时长再等。 */
      function watchGreeting() {
        clearTimeout(greetGuard);
        if (pose !== 'greet' || mv.paused || !mv.duration) return;
        var start = mv.currentTime;
        greetGuard = setTimeout(function () {
          if (disposed || !mv || pose !== 'greet') return;
          if (!mv.paused && mv.currentTime > start && mv.currentTime < mv.duration) watchGreeting();
          else showPose('idle');
        }, (mv.duration - start) * 1000 + 1000);
      }

      /* opacity:0 不会停止 WebGL。面板遮住角色时暂停，恢复时接着播当前动作。 */
      function syncPlayback(restart) {
        if (disposed || !mv || !mv.loaded) return;
        var covered = !aiPanel.hidden && (!wide.matches || aiPanel.classList.contains('is-max'));
        if (motion.matches || document.hidden || covered) {
          clearTimeout(greetGuard);
          mv.pause();
        } else if (mv.paused || restart === true) {
          mv.play(pose === 'greet' ? { repetitions: 1 } : {});
          if (pose === 'greet') watchGreeting();
        }
      }

      /* 只在待机时计时；切动作、换肤、减少动态都会取消旧计时。 */
      function showPose(next) {
        if (motion.matches) next = 'idle';
        if (next === 'greet' && pose === 'greet') { syncPlayback(); return; }
        clearTimers();
        var clip = cfg.clips[next];
        if (!hasAnim(clip)) clip = cfg.clips.idle;
        if (next === 'idle' && !motion.matches && hasAnim(cfg.clips.sit)) {
          sitTimer = setTimeout(function () { showPose('sit'); }, 10000);
        }
        if (next === 'greet') {
          /* 暂停后切片会重置被打断的动作。不能直接拖 currentTime：它会倒带
             整个混合器，快速重开时连正在淡出的坐姿都会被重新叠到站姿上。 */
          if (interrupted) mv.pause();
        } else if (pose === 'greet') {
          interrupted = !mv.paused;
        }
        pose = next;
        stage.setAttribute('data-pose', pose);
        mv.animationName = clip;
        /* animationName 的异步更新会恢复默认无限循环。等它提交后再指定只播一遍，
           由 finished 回位，不用固定 2.6s 截断 Wave (3.2s) / Greeting (5.13s)。 */
        mv.updateComplete.then(function () {
          if (disposed || !mv || pose !== next) return;
          syncPlayback(next === 'greet');
        });
      }

      function apply(s) {
        state = s;
        var thinking = s === 'thinking';
        stage.classList.toggle('is-thinking', thinking);
        stage.classList.toggle('is-think-anim', thinking && hasAnim(cfg.clips.thinking));
        if (!mv || !mv.loaded) return;
        if (thinking) showPose('thinking');
        else if (s === 'greet' && hasAnim(cfg.clips.greet)) showPose('greet');
        else showPose('idle');
      }

      function onMotionChange() {
        if (!mv || !mv.loaded) return;
        if (motion.matches) {
          mv.pause();
          /* 即使已切回 Idle，也要清掉正在淡出的姿势，再停在待机首帧。 */
          mv.requestUpdate('animationName');
        }
        apply(state === 'thinking' ? 'thinking' : 'idle');
      }
      motion.addEventListener('change', onMotionChange);
      wide.addEventListener('change', syncPlayback);
      document.addEventListener('visibilitychange', syncPlayback);
      var panelObserver = new MutationObserver(syncPlayback);
      panelObserver.observe(aiPanel, { attributes: true, attributeFilter: ['class'] });

      function fail(msg) {
        if (disposed) return;
        clearTimers();
        mv = null;
        stage.classList.remove('is-mv-ready', 'is-think-anim');
        stage.removeAttribute('data-pose');
        fallback3D(host, msg);
      }

      function boot() {
        if (booted || disposed) return;
        booted = true;
        ensureModelViewer().then(function () {
          if (disposed) return;
          var localSrc = BASE + 'models/' + cfg.file;
          var src = (window.AssetURL && window.AssetURL.model) ? window.AssetURL.model(cfg.file) : localSrc;
          mv = document.createElement('model-viewer');
          mv.className = 'ai-mv';
          mv.setAttribute('src', src);
          mv.setAttribute('alt', cfg.name + ' 3D 模型');
          mv.inert = true; /* 交互和无障碍名称由外层按钮提供 */
          mv.setAttribute('animation-name', cfg.clips.idle);
          mv.setAttribute('animation-crossfade-duration', '620');
          /* 两个 GLB 的站姿约高 115 个场景单位，男版绑定姿态还是横躺的。
             按整段骨骼运动包络取景，不让静态包围球把镜头半径钳回默认值。
             同一镜头覆盖站立、举手、坐下，窄屏只缩放舞台，不中途推拉镜头。 */
          mv.setAttribute('camera-target', cfg.target);
          mv.setAttribute('camera-orbit', '0deg 82deg 300m');
          mv.setAttribute('min-camera-orbit', 'auto auto 300m');
          mv.setAttribute('max-camera-orbit', 'auto auto 300m');
          mv.setAttribute('field-of-view', '30deg');
          mv.setAttribute('interaction-prompt', 'none');
          mv.setAttribute('touch-action', 'pan-y');
          mv.setAttribute('loading', 'eager');
          mv.addEventListener('load', function () {
            if (disposed || !mv) return;
            var loading = host.querySelector('.ai-mv-loading');
            if (loading) loading.remove();
            stage.classList.add('is-mv-ready');
            apply(state === 'thinking' || state === 'answer' ? state : 'greet');
            signalReady(host);
            armHint();
          });
          mv.addEventListener('pause', function () { clearTimeout(greetGuard); });
          mv.addEventListener('finished', function () {
            if (disposed || !mv || motion.matches) return;
            /* 点击本身也是一次交互，从待机重新计时，避免挥手结束瞬移回坐姿。 */
            if (pose === 'greet') showPose('idle');
            /* 淡出的问候也可能在交叉过渡中结束，不让旧事件暂停新动作。 */
            else syncPlayback();
          });
          mv.addEventListener('error', function () {
            if (disposed || !mv) return;
            if (src !== localSrc) {
              src = localSrc;
              mv.setAttribute('src', localSrc);
            } else fail('模型加载失败');
          });
          host.appendChild(mv);
        }).catch(function () { fail('3D 组件加载失败'); });
      }

      /* DOM 就绪且主线程空闲就开拉；点角色可插队加载。 */
      function scheduleBoot() {
        if (disposed || booted) return;
        if (window.requestIdleCallback) requestIdleCallback(boot, { timeout: 1200 });
        else setTimeout(boot, 300);
      }
      if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', scheduleBoot, { once: true });
      else scheduleBoot();

      return {
        setState: apply,
        boot: boot,
        destroy: function () {
          disposed = true;
          clearTimers();
          motion.removeEventListener('change', onMotionChange);
          wide.removeEventListener('change', syncPlayback);
          document.removeEventListener('visibilitychange', syncPlayback);
          panelObserver.disconnect();
          host.__onSkinReady = null;
          if (mv) mv.remove();
        }
      };
    };
  }

  /* ─────────────── 2D 皮肤工厂 ─────────────── */

  function createStatic(svg, stateClass) {
    return function (host) {
      host.innerHTML = svg;
      var t = null;
      return {
        setState: function (s) {
          host.classList.remove('is-thinking', 'is-answer', 'is-greet');
          if (s === 'thinking') host.classList.add('is-thinking');
          if (s === 'answer' || s === 'greet') host.classList.add('is-answer');
          if (t) clearTimeout(t);
          if (s === 'answer' || s === 'greet') {
            t = setTimeout(function () { host.classList.remove('is-answer'); }, 2600);
          }
          if (stateClass) stateClass(host, s);
        },
        destroy: function () { if (t) clearTimeout(t); }
      };
    };
  }

  /* 看板娘：鼠标视差跟随 */
  function createLive2D(host) {
    host.innerHTML = SVG_L2D;
    var layers = host.querySelectorAll('.sk-l2d-layer');
    var t = null;
    function onMove(e) {
      var r = host.getBoundingClientRect();
      var dx = ((e.clientX - r.left) / r.width - .5) * 2;
      var dy = ((e.clientY - r.top) / r.height - .5) * 2;
      for (var i = 0; i < layers.length; i++) {
        var d = parseFloat(layers[i].getAttribute('data-depth')) || .5;
        layers[i].style.transform = 'translate(' + (dx * 7 * d).toFixed(1) + 'px,' + (dy * 5 * d).toFixed(1) + 'px)';
      }
    }
    function onLeave() {
      for (var i = 0; i < layers.length; i++) layers[i].style.transform = '';
    }
    document.addEventListener('mousemove', onMove);
    host.addEventListener('mouseleave', onLeave);
    return {
      setState: function (s) {
        host.classList.toggle('is-answer', s === 'answer' || s === 'greet');
        if (t) clearTimeout(t);
        if (s === 'answer' || s === 'greet') t = setTimeout(function () { host.classList.remove('is-answer'); }, 2600);
      },
      destroy: function () {
        document.removeEventListener('mousemove', onMove);
        host.removeEventListener('mouseleave', onLeave);
        if (t) clearTimeout(t);
      }
    };
  }

  /* 桌宠：随机状态机 + 拖拽 */
  function createDeskPet(host) {
    host.classList.add('sk-pet-host');
    host.innerHTML = '<div class="sk-pet-shadow"></div>' +
      '<div class="sk-pet" data-state="idle">' + SVG_PET + '</div>';
    var pet = host.querySelector('.sk-pet');
    var shadow = host.querySelector('.sk-pet-shadow');
    var x = 18, dir = 1, state = 'idle', timer = null, dragging = false, dragX = 0, startX = 0;
    var states = ['idle', 'idle', 'walk', 'sit', 'walk', 'jump', 'wave'];

    function tick() {
      if (dragging) return schedule(700);
      var next = states[Math.floor(Math.random() * states.length)];
      state = next;
      pet.setAttribute('data-state', next);
      if (next === 'walk') {
        dir = Math.random() < .5 ? -1 : 1;
        var steps = 8 + Math.floor(Math.random() * 8);
        var step = 0;
        var walkTimer = setInterval(function () {
          x += dir * 7;
          var max = host.clientWidth - 60;
          if (x < 0) { x = 0; dir = 1; }
          if (x > max) { x = max; dir = -1; }
          pet.style.left = x + 'px';
          shadow.style.left = x + 'px';
          if (++step >= steps) { clearInterval(walkTimer); pet.setAttribute('data-state', 'idle'); }
        }, 110);
      }
      schedule(1400 + Math.random() * 2200);
    }
    function schedule(ms) { if (timer) clearTimeout(timer); timer = setTimeout(tick, ms); }

    function down(e) {
      dragging = true;
      startX = e.clientX; dragX = x;
      pet.classList.add('is-dragging');
      pet.setAttribute('data-state', 'idle');
      if (pet.setPointerCapture && e.pointerId !== undefined) pet.setPointerCapture(e.pointerId);
      e.preventDefault();
    }
    function move(e) {
      if (!dragging) return;
      x = Math.max(0, Math.min(host.clientWidth - 60, dragX + e.clientX - startX));
      pet.style.left = x + 'px';
      shadow.style.left = x + 'px';
    }
    function up() {
      if (!dragging) return;
      dragging = false;
      pet.classList.remove('is-dragging');
      schedule(500);
    }
    pet.addEventListener('pointerdown', down);
    document.addEventListener('pointermove', move);
    document.addEventListener('pointerup', up);
    x = 18; pet.style.left = x + 'px'; shadow.style.left = x + 'px';
    schedule(900);

    return {
      setState: function (s) {
        if (dragging) return;
        if (s === 'answer' || s === 'greet') { pet.setAttribute('data-state', 'wave'); }
        else if (s === 'thinking') { pet.setAttribute('data-state', 'jump'); }
      },
      destroy: function () {
        if (timer) clearTimeout(timer);
        pet.removeEventListener('pointerdown', down);
        document.removeEventListener('pointermove', move);
        document.removeEventListener('pointerup', up);
      }
    };
  }

  /* 专属形象：优先 AI 生成立绘，失败回退本地吉祥物 */
  function createGenerated(host) {
    host.innerHTML = SVG_MASCOT;
    var img = document.createElement('img');
    img.className = 'sk-gen-img';
    img.alt = '陈培胜的数字分身形象';
    img.src = BASE + 'generated.png';
    img.onload = function () { host.innerHTML = ''; host.appendChild(img); };
    var t = null;
    return {
      setState: function (s) {
        host.classList.toggle('is-thinking', s === 'thinking');
        if (s === 'answer' || s === 'greet') {
          host.classList.add('is-answer');
          if (t) clearTimeout(t);
          t = setTimeout(function () { host.classList.remove('is-answer'); }, 2400);
        }
      },
      destroy: function () { if (t) clearTimeout(t); }
    };
  }

  /* 本人形象：粗描边立绘（透明底 PNG），呼吸 / 侧头 / 跳动三态 */
  function createSelfPet(host) {
    var t = null;
    host.innerHTML =
      '<div class="sk-pet-shadow"></div>' +
      '<img class="sk-pet-img" alt="个人形象 立绘" src="' + BASE + 'pet-self.png">';
    return {
      setState: function (s) {
        host.classList.toggle('is-thinking', s === 'thinking');
        if (s === 'answer' || s === 'greet' || s === 'click') {
          host.classList.add('is-answer');
          if (t) clearTimeout(t);
          t = setTimeout(function () { host.classList.remove('is-answer'); }, s === 'click' ? 900 : 2400);
        }
      },
      destroy: function () { if (t) clearTimeout(t); }
    };
  }

  /* ─────────────── 皮肤清单 ─────────────── */

  var SKINS = [
    {
      id: 'self3d', key: '1', group: '3D 真模型 · 本地 GLB', name: '个人形象 3D',
      meta: '混元 3D + Mixamo 骨骼 · 5 万面 / 0.85MB · 待机 / 挥手 / 盘腿坐',
      note: '混元 3D 直接导出 5 万面模型（自带完整 UV 与贴图），OBJ 上传 Mixamo 自动绑骨（41 根骨骼）一次成功，无需体素水密化与权重回灌：呼吸待机 Idle、双臂举高挥手 Wave、盘腿坐 Sit 三段真实骨骼动画，Draco + WebP 压缩后仅 0.85MB。首访落地先挥手，待机 10 秒盘腿坐；点击会再挥一次手。',
      create: create3D({
        file: 'MaleRigged.glb?v=20261120H', name: '个人形象 3D',
        target: '-3m 59m 0m',
        clips: { idle: 'Idle', greet: 'Wave', sit: 'Sit' }
      })
    },
    {
      id: 'female3d', key: '2', group: '3D 真模型 · 本地 GLB', name: '温柔形象 3D',
      meta: '混元 3D + Mixamo 骨骼 · 5 万面 / 0.82MB · 斯文问候 / 托腮思考',
      note: '温柔斯文版：混元 3D 女性模型上传 Mixamo 自动绑骨，四段真实骨骼动画——Standing Greeting 斯文问候、Idle 呼吸待机、Think 手托下巴思考、Sitting 翘腿坐姿。Draco + WebP 压缩后 0.82MB。首访落地先问候，提问时起身托腮思考；点击会再问候一次。坐姿是“坐椅子”姿势，舞台没有椅子会悬空穿帮，故不自动落座、保持站姿。',
      create: create3D({
        file: 'FemaleRigged.glb?v=20261121U', name: '温柔形象 3D',
        target: '0m 59m 0m',
        /* 女版 Sit 需要椅子，不在悬浮舞台自动落座。 */
        clips: { idle: 'Idle', greet: 'Greeting', thinking: 'Think' }
      })
    }
  ];

  function byId(id) { for (var i = 0; i < SKINS.length; i++) if (SKINS[i].id === id) return SKINS[i]; return null; }

  /* ─────────────── 舞台 / 菜单 DOM ─────────────── */

  var stage = document.createElement('div');
  stage.className = 'ai-stage is-booting';   /* 先藏住，等 activate 里就绪后整块放行 */
  stage.id = 'aiStage';
  stage.setAttribute('role', 'button');
  stage.setAttribute('aria-controls', 'aiPanel');
  stage.setAttribute('tabindex', '0');
  stage.setAttribute('aria-label', '陈培胜的数字分身，点击开始对话');
  stage.innerHTML =
    '<div class="ai-stage-actor" id="aiActor"></div>' +
    '<div class="ai-stage-ground" aria-hidden="true"></div>' +
    '<div class="ai-stage-name" id="aiSkinName"></div>' +
    '<div class="ai-stage-hint" id="aiStageHint"><i class="ai-stage-hint-dot" aria-hidden="true"></i>点我问 <b>AI数字分身</b></div>' +
    '<div class="ai-stage-think" id="aiStageThink" aria-hidden="true"><i></i><i></i><i></i></div>' +
    '<button class="ai-stage-menu-btn" id="aiSkinBtn" type="button" aria-label="打开皮肤菜单">&#9672;</button>';
  aiFab.parentNode.insertBefore(stage, aiFab);

  var menu = document.createElement('div');
  menu.className = 'ai-skin-menu';
  menu.id = 'aiSkinMenu';
  menu.hidden = true;
  menu.innerHTML =
    '<div class="ai-skin-menu-head">' +
      '<span class="ai-skin-menu-title">SKINS // 角色皮肤</span>' +
      '<span class="ai-skin-menu-sub" id="aiSkinCount"></span>' +
      '<button class="ai-skin-menu-x" id="aiSkinClose" type="button" aria-label="关闭皮肤菜单">×</button>' +
    '</div>' +
    '<div class="ai-skin-menu-body" id="aiSkinBody"></div>' +
    '<div class="ai-skin-menu-foot">' +
      '<b>右键</b> 角色 · <b>双击</b> 角色 · <b>长按</b>（手机） · 点 <b>◈</b> · 按 <b>S</b> 都能打开菜单；数字 <b>1–9</b> 直接切换。' +
      '<div class="ai-skin-note" id="aiSkinNote"></div>' +
    '</div>';
  document.body.appendChild(menu);

  var actor = stage.querySelector('#aiActor');
  var nameEl = stage.querySelector('#aiSkinName');
  var bodyEl = menu.querySelector('#aiSkinBody');
  var noteEl = menu.querySelector('#aiSkinNote');
  menu.querySelector('#aiSkinCount').textContent = SKINS.length + ' 款 · 全部离线可用';

  var cardsHtml = '', lastGroup = '';
  SKINS.forEach(function (s) {
    if (s.group !== lastGroup) {
      if (lastGroup) cardsHtml += '</div>';
      cardsHtml += '<div class="ai-skin-group">' + s.group + '</div><div class="ai-skin-grid">';
      lastGroup = s.group;
    }
    cardsHtml +=
      '<button class="ai-skin-card" type="button" data-skin="' + s.id + '">' +
        '<span class="ai-skin-card-key">' + s.key + '</span>' +
        '<span class="ai-skin-card-txt">' +
          '<span class="ai-skin-card-name">' + s.name + '</span>' +
          '<span class="ai-skin-card-meta">' + s.meta + '</span>' +
        '</span>' +
      '</button>';
  });
  cardsHtml += '</div>';
  bodyEl.innerHTML = cardsHtml;

  /* ─────────────── 切换逻辑 ─────────────── */

  var current = null, instance = null, host = null;

  function setState(s) { if (instance && instance.setState) instance.setState(s); }

  /* ── 整块原子呈现 ─────────────────────────────────────────────
     以前右下角这一块是“谁先到谁先显示”：SVG 占位 →（2.6s 定时器）入口标签
     → 最后才是模型和挥手，观感像内容在分批加载。
     现在舞台带 is-booting 整体不可见，模型 load（或降级/2D 同步创建）后
     一次性淡入；挥手由 load 事件触发，标签跟着同一个节拍出来，三者同帧。
     弱网/组件异常时 12s 兜底放行，避免角落一直空着。 */
  var bootGuard = null, pendingPop = false, hintArmed = false;

  function revealStage(noHint) {
    if (bootGuard) { clearTimeout(bootGuard); bootGuard = null; }
    if (!stage.classList.contains('is-booting')) return;
    stage.classList.remove('is-booting');
    if (pendingPop && !wasOpen) stage.classList.add('is-switching');
    pendingPop = false;
    /* 12s 兜底那次只把块儿放出来（可能还停在占位），标签等真就绪再挂 */
    if (!noHint) armHint();
    /* 供其它模块复用同一节拍（如以后要恢复招呼气泡，见 main.js aiShowTip） */
    try { document.dispatchEvent(new CustomEvent('cpai:stage-ready')); } catch (e) {}
  }

  function activate(id, silent) {
    var skin = byId(id);
    if (!skin || (silent && current === skin)) return;
    if (instance && instance.destroy) { try { instance.destroy(); } catch (e) {} }
    /* 换皮同样整块替换：新皮肤就绪前先整体隐藏，避免"旧皮消失 → 空场 → 新皮" */
    stage.classList.add('is-booting');
    stage.classList.remove('is-switching', 'is-mv-ready', 'is-thinking', 'is-think-anim');
    stage.removeAttribute('data-pose');
    pendingPop = !silent;
    if (bootGuard) { clearTimeout(bootGuard); bootGuard = null; }
    bootGuard = setTimeout(function () { revealStage(true); }, 12000);

    actor.innerHTML = '';
    host = document.createElement('div');
    host.className = 'ai-skin-host';
    actor.appendChild(host);
    host.__onSkinReady = revealStage;   /* create3D 在 load / 降级时回调 */
    try { instance = skin.create(host) || {}; } catch (e) {
      instance = {};
      host.removeAttribute('data-skin-3d');
      fallback3D(host, '组件不可用');
    }
    current = skin;
    stage.setAttribute('data-skin', id);
    nameEl.textContent = skin.name;
    noteEl.innerHTML = '<b>' + skin.name + '</b> · ' + skin.note;
    var cards = bodyEl.querySelectorAll('.ai-skin-card');
    for (var i = 0; i < cards.length; i++) {
      cards[i].classList.toggle('is-active', cards[i].getAttribute('data-skin') === id);
    }
    try { localStorage.setItem(STORE, id); } catch (e) {}
    /* 2D 皮肤渲染是同步的，创建完就整块放行；3D 等 model-viewer 的 load */
    if (!host.hasAttribute('data-skin-3d')) revealStage();
    setState(wasTyping ? 'thinking' : 'idle');
  }

  function savedSkin() {
    try {
      var v = localStorage.getItem(STORE);
      if (v && byId(v)) return v;   /* 只剩个人形象 3D，老访客的旧皮肤 id 统一回落 */
    } catch (e) {}
    return 'self3d';
  }

  /* ─────────────── 菜单开关 ─────────────── */

  function openMenu() {
    if (GENDER_SWITCH_ONLY || SKINS.length < 2) return;   /* 性别切换由隐藏按钮统一控制 */
    /* 换皮肤时先收起问答面板，避免两个浮层叠在一起 */
    if (!aiPanel.hidden) aiFab.click();
    menu.hidden = false;
  }
  function closeMenu() { menu.hidden = true; }
  function toggleMenu() { menu.hidden ? openMenu() : closeMenu(); }

  /* ── 常驻入口提示 ─────────────────────────────────────────────
     角色是把 ai-fab 视觉隐藏后的唯一入口，之前没有任何标识；
     模型就绪后浮出一次，约 9s 后收起，hover / 键盘聚焦再出现，点击即收。 */
  var hintEl = stage.querySelector('#aiStageHint');
  var hintSettled = false;
  function showHint() { if (hintEl) hintEl.classList.add('is-on'); }
  function hideHint() { if (hintEl) hintEl.classList.remove('is-on'); }
  /* 标签不再自己掐表：由 revealStage 在"模型可画"的同一拍调起，
     所以挥手、角色、标签是一起出现的，不会先飘一个标签在空位置上。
     延迟 260ms 只是让它跟角色的淡入错开半拍，视觉上属于同一次出现。 */
  function armHint() {
    if (hintArmed) return;
    hintArmed = true;
    setTimeout(function () {
      if (aiPanel.hidden && !document.body.classList.contains('ai-panel-open') && !document.querySelector('.ai-fab-tip')) showHint();
    }, 260);
    setTimeout(function () {
      hintSettled = true;
      if (!stage.matches(':hover, :focus')) hideHint();
    }, 9260);
  }
  stage.addEventListener('mouseenter', showHint);
  stage.addEventListener('mouseleave', function () { if (hintSettled) hideHint(); });
  stage.addEventListener('focus', showHint);
  stage.addEventListener('blur', function () { if (hintSettled) hideHint(); });

  /* 单击 = 打开问答（走原 aiFab，完全复用原逻辑）。
     皮肤菜单由性别切换统一接管（GENDER_SWITCH_ONLY），不再需要双击判定，
     因此去掉原来的 230ms 等待：点击即时响应，移动端也不用再区分长按。 */
  stage.addEventListener('click', function (e) {
    if (!aiPanel.hidden || (e.target.closest && e.target.closest('.ai-stage-menu-btn'))) return;
    if (instance && instance.boot) instance.boot();   /* 点击即插队加载 3D，不等 idle */
    hideHint();
    aiFab.click();
  });
  stage.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      if (!e.repeat) stage.click();
    }
  });
  if (GENDER_SWITCH_ONLY || SKINS.length < 2) { stage.querySelector('#aiSkinBtn').style.display = 'none'; }
  stage.querySelector('#aiSkinBtn').addEventListener('click', function (e) {
    e.stopPropagation(); toggleMenu();
  });
  menu.querySelector('#aiSkinClose').addEventListener('click', closeMenu);
  bodyEl.addEventListener('click', function (e) {
    var btn = e.target.closest ? e.target.closest('[data-skin]') : null;
    if (!btn) return;
    activate(btn.getAttribute('data-skin'));
  });

  /* ─────────────── 与问答面板的状态联动（不修改 main.js） ─────── */

  var wasTyping = !aiPanel.hidden && !!(aiBody && aiBody.querySelector('.ai-typing'));
  var wasTip = false;
  var wasOpen = aiPanel.hidden === false;
  stage.inert = wasOpen;
  document.body.classList.toggle('ai-panel-open', wasOpen);

  if (window.MutationObserver) {
    var mo = new MutationObserver(function () {
      var open = !aiPanel.hidden;
      var typing = open && !!(aiBody && aiBody.querySelector('.ai-typing'));
      if (open !== wasOpen) {
        wasOpen = open;
        stage.inert = open;
        document.body.classList.toggle('ai-panel-open', open);
        if (open) { hideHint(); stage.classList.remove('is-switching'); }
        setState(!open ? 'idle' : typing ? 'thinking' : 'greet');
      } else if (typing !== wasTyping) {
        setState(typing ? 'thinking' : 'answer');
      }
      wasTyping = typing;
    });
    mo.observe(aiPanel, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden'] });
    if (aiBody) mo.observe(aiBody, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });

    /* 招呼气泡出现时让角色挥手（数字分身打招呼；自动弹出已停用，此观察保留兼容） */
    var tipMo = new MutationObserver(function () {
      var tip = document.querySelector('.ai-fab-tip');
      var now = !!tip;
      if (now !== wasTip) {
        wasTip = now;
        if (now && aiPanel.hidden) setState('greet');
        else if (!now && aiPanel.hidden) setState('idle');
        /* 气泡和常驻标签都指向人物头顶，两层文案会叠在一起：气泡在时让标签先退场 */
        if (now) hideHint();
        else if (!hintSettled) showHint();
      }
    });
    tipMo.observe(aiFab.parentNode, { childList: true });
  }

  /* ─────────────── 启动 ─────────────── */

  activate(savedSkin(), true);
  document.body.classList.add('has-ai-skin');

  window.CPAI_SKINS = {
    list: function () { return SKINS.map(function (s) { return s.key + ' ' + s.id + ' — ' + s.name; }); },
    use: activate,
    menu: toggleMenu,
    current: function () { return current && current.id; }
  };
})();
