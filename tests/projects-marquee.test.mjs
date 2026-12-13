import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';

const ROOT = new URL('../', import.meta.url);
const read = (p) => readFileSync(new URL(p, ROOT), 'utf8');

test('项目作品与个人作品合并为单一板块（两条首页线）', () => {
  for (const page of ['index.html', 'src/pages/index.astro']) {
    const src = read(page);
    assert.equal((src.match(/id="projects"/g) || []).length, 1, `${page} 应有唯一 #projects`);
    assert.ok(!src.includes('id="works"'), `${page} 不应再有独立的 #works 板块`);
    assert.ok(!/href="#works"/.test(src), `${page} 导航不应再指向 #works`);
    assert.match(src, /id="worksScroller"/, `${page} 应有横向轨道容器`);
    assert.match(src, /id="worksGrid"/, `${page} 应有轨道内容节点`);
    assert.match(src, /项目作品[\s\S]{0,200}?WORKS/, `${page} 标题应为项目作品`);
  }
});

test('轨道同时承载企业项目卡与个人作品卡', () => {
  const main = read('js/main.js');
  assert.match(main, /initWorksMarquee/, '应有横向轨道初始化');
  assert.match(main, /_projCards \+ _workCards/, '两组卡片应拼进同一条轨道');
  assert.match(main, /<div class="works-set">/, '轨道内容应由 works-set 承载');
  assert.ok(!/layoutWorks/.test(main), '旧的 CSS 动画布局函数应移除');
  assert.ok(!/animation: worksScroll/.test(read('css/style.css')), '不应再依赖 CSS 动画滚动');
});

test('鼠标拖拽 / 键盘 / 触摸都接入且不吞点击', () => {
  const main = read('js/main.js');
  const css = read('css/style.css');
  assert.match(main, /addEventListener\('pointerdown', onDown\)/, '应监听 pointerdown');
  assert.match(main, /window\.addEventListener\('pointermove', onMove/, '移动应挂 window 以支持拖出轨道');
  assert.match(main, /window\.addEventListener\('pointerup', onUp/, '抬起应挂 window');
  assert.match(main, /pMoved > 4\)[\s\S]{0,120}?setPointerCapture/, '确认拖拽后才捕获指针');
  assert.ok(!/pointerdown[\s\S]{0,160}?preventDefault\(\)/.test(main), 'pointerdown 不能 preventDefault（会压掉 click）');
  assert.match(main, /suppressClick/, '拖拽结束应抑制误触 click');
  assert.match(main, /ArrowLeft|ArrowRight/, '应支持左右方向键');
  assert.match(main, /prefers-reduced-motion/, '应尊重减弱动效偏好');
  assert.match(css, /\.works-scroller\.js-marquee[^}]*touch-action:\s*pan-y/, '触摸横滑交给轨道、竖滑留给页面');
});

test('个人作品卡复用项目卡外壳，只加排版封面', () => {
  const main = read('js/main.js');
  const astro = read('src/pages/index.astro');
  const css = read('css/style.css');
  /* 渲染出来的作品卡同时带 proj-card / work-card：边框、阴影、标题、meta、标签全部继承项目卡 */
  assert.match(main, /'<article class="proj-card work-card/, '运行时作品卡应复用项目卡外壳');
  assert.match(astro, /class=\{`proj-card work-card\$\{caseHref/, 'SSG 作品卡应复用项目卡外壳');
  assert.match(css, /\.work-cover\s*\{/, '应有档案封面区');
  assert.match(css, /\.work-cover-en\s*\{/, '封面应使用统一排版英文名');
  assert.ok(!/\.work-title\s*\{/.test(css), '旧的小标题样式应移除');
  assert.ok(!/\.work-tech\s*\{/.test(css), '旧的小标签样式应移除');
  /* 两张卡的宽度由同一条轨道规则给出 */
  assert.match(css, /\.works-track \.proj-card\s*\{[^}]*width:\s*440px/, '卡片宽度应统一');
});

test('个人作品卡必须有真实封面图，并有排版封面兜底', () => {
  const main = read('js/main.js');
  const astro = read('src/pages/index.astro');
  const css = read('css/style.css');
  assert.match(main, /images\/work-' \+ num \+ '\.jpg/, '运行时按编号解析封面图');
  assert.match(main, /work-cover-img/, '运行时应渲染封面图');
  assert.match(astro, /images\/work-\$\{num\}\.jpg/, 'SSG 同样按编号解析封面图');
  assert.match(astro, /work-cover-img/, 'SSG 应渲染封面图');
  assert.match(css, /\.work-cover-img\s*\{[^}]*object-fit:\s*cover/, '封面图应铺满媒体区');
  assert.match(css, /\.work-cover-fallback\s*\{[^}]*position:\s*absolute/, '应有排版封面回退层');
  assert.match(css, /cover-img-error \.work-cover-img\s*\{\s*display:\s*none/, '图片失败时应露出回退层');
  /* 七张封面图必须真实存在且不是占位小文件 */
  for (let i = 1; i <= 7; i++) {
    const p = `images/work-${String(i).padStart(2, '0')}.jpg`;
    const st = statSync(new URL(p, ROOT));
    assert.ok(st.size > 40 * 1024, `${p} 应是一张真实封面图`);
  }
});

test('首尾衔接无额外内边距（克隆组不再各留安全区）', () => {
  const css = read('css/style.css');
  const track = css.match(/\.works-track \{[^}]*\}/);
  const set = css.match(/\.works-set \{[^}]*\}/);
  assert.ok(track, '应有 .works-track 规则');
  assert.match(track[0], /padding-left:\s*var\(--ws-pad/, '安全区只挂在轨道开头');
  assert.ok(set, '应有 .works-set 规则');
  assert.ok(!/padding-left/.test(set[0]), '组内不能再有左内边距，否则首尾会叠加成双倍空档');
  assert.match(set[0], /padding-right:\s*22px/, '组尾保留一个常规卡片间距');
});

test('轨道脱离内容宽限制并保留无 JS 兜底', () => {
  const css = read('css/style.css');
  assert.match(css, /\.section-tint > \.works-scroller\s*\{[^}]*max-width:\s*none/, '全幅轨道需突破 1200 内容宽');
  assert.match(css, /\.works-scroller\s*\{[^}]*overflow-x:\s*auto/, '无 JS 时应可原生横向滚动');
  assert.match(css, /\.section:not\(#projects\)/, '视口隔离需排除轨道板块');
  assert.match(css, /\.works-track \.proj-card\s*\{[^}]*width:\s*440px/, '项目卡应有轨道内固定卡宽');
});

test('板块可见性合并：任一侧有数据即展示', () => {
  const ts = read('src/lib/section-visibility.ts');
  const main = read('js/main.js');
  assert.ok(!/works:\s*worksVisible/.test(ts), 'TS 规则不应再保留独立 works 板块');
  assert.match(ts, /projects:[\s\S]{0,120}?worksVisible\(x\)/, 'TS 规则应把 works 并入 projects');
  assert.match(main, /projects:[\s\S]{0,160}?worksVisible\(d\)/, '运行时规则应同口径');
});
