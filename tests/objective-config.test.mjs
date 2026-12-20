/* 求职意向板块默认隐藏 + 状态联动 + 动态重排的静态契约回归。
   覆盖：静态首页 / Astro 首页默认隐藏、状态元素标记、导航与 SEC 默认编号、
   运行时 main.js 联动逻辑、后台（旧静态 + React）配置入口、构建脚本收录。 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const ROOT = new URL('../', import.meta.url);
const read = (p) => readFileSync(new URL(p, ROOT), 'utf8');

const STATUS_CLASSES = [
  ['status-pill', '顶部导航栏状态'],
  ['hero-meta', '首屏状态'],
  ['idcard-status', '人才档案终端状态'],
];

function tagOf(html, needle) {
  const idx = html.indexOf(needle);
  assert.ok(idx >= 0, '找不到 ' + needle);
  const start = html.lastIndexOf('<', idx);
  const end = html.indexOf('>', idx);
  return html.slice(start, end + 1);
}

test('静态首页：求职意向默认隐藏，状态标签默认隐藏且带联动标记', () => {
  const html = read('index.html');
  const objTag = tagOf(html, 'id="objective"');
  assert.match(objTag, /\bhidden\b/, '求职意向 section 默认 hidden');

  const navObj = tagOf(html, 'data-sec="objective"');
  assert.match(navObj, /\bhidden\b/, '求职意向导航项默认 hidden');

  for (const [cls, label] of STATUS_CLASSES) {
    const tag = tagOf(html, `class="${cls}"`);
    assert.match(tag, /\bhidden\b/, label + ' 默认 hidden');
    assert.match(tag, /data-cs-status/, label + ' 必须带 data-cs-status 联动标记');
  }

  const dlTag = tagOf(html, 'id="idcardFields"');
  assert.match(dlTag, /is-status-off/, '档案卡字段容器默认按状态关闭收口');
});

test('静态首页：默认编号与隐藏状态一致（联系方式 06 / 留言墙 07）', () => {
  const html = read('index.html');
  const navs = [...html.matchAll(/<a href="#([a-z]+)" data-sec="([a-z]+)"[^>]*>[\s\S]*?<span class="nav-no">(\d+)<\/span>/g)]
    .map((m) => ({ id: m[2], hidden: /\bhidden\b/.test(m[0].split('>')[0]), no: m[3] }));
  const visible = navs.filter((n) => !n.hidden);
  assert.deepEqual(visible.map((n) => n.id), ['about', 'projects', 'experience', 'skills', 'education', 'contact', 'wall']);
  assert.deepEqual(visible.map((n) => n.no), ['01', '02', '03', '04', '05', '06', '07']);

  const secs = [...html.matchAll(/<section class="section[^"]*" id="([a-z]+)"[^>]*>[\s\S]*?<span class="section-no">SEC\.(\d+)<\/span>/g)]
    .map((m) => ({ id: m[1], hidden: /\bhidden\b/.test(m[0].split('>')[0]), no: m[2] }));
  const visSecs = secs.filter((s) => !s.hidden);
  assert.deepEqual(visSecs, visible, '默认可见板块与导航编号应完全一致');
  for (const id of ['awards', 'objective']) {
    assert.ok(secs.find((s) => s.id === id).hidden);
    assert.ok(navs.find((n) => n.id === id).hidden);
  }
});

test('Astro 首页：构建期同样默认隐藏求职意向与状态，并保留运行时入口', () => {
  const astro = read('src/pages/index.astro');
  assert.match(astro, /const RULES: Record<string, boolean> = \{ \.\.\.DATA_RULES, objective: false, awards: false \}/);
  assert.match(astro, /<section class="section section-tint" id="objective" hidden>/);
  assert.match(astro, /href=\{`#\$\{id\}`\} data-sec=\{id\} hidden=\{RULES\[id\] === false\}/);
  for (const cls of ['status-pill', 'hero-meta', 'idcard-status']) {
    const tag = tagOf(astro, `class="${cls}"`);
    assert.match(tag, /data-cs-status/, cls + ' 带联动标记');
    assert.match(tag, /\bhidden\b/, cls + ' 默认 hidden');
  }
  assert.match(astro, /id="idcardFields"/);
  assert.match(astro, /is-status-off/);
  assert.match(astro, /js\/objective-switch\.js/);
});

test('main.js：求职意向受开关控制，状态联动 + 隐藏板块不抢导航高亮 + 重排后重新适配顶栏', () => {
  const main = read('js/main.js');
  assert.match(main, /objective: objectiveHasData\(d\) && objectiveEnabled === true/);
  assert.match(main, /function setObjectiveVisible\(visible\)/);
  assert.match(main, /window\.setObjectiveVisible = setObjectiveVisible/);
  assert.match(main, /data-cs-status/);
  assert.match(main, /setStatusVisible\(RULES\.objective === true\)/);
  assert.match(main, /is-status-off/);
  /* 高亮跳过隐藏板块（否则 hidden 的 objective offsetTop=0 会抢高亮） */
  assert.match(main, /if \(!sec\.hidden && sec\.offsetParent !== null && sec\.offsetTop <= pos\)/);
  assert.match(main, /link\.classList\.toggle\('active', !link\.hidden && link\.dataset\.sec === currentId\)/);
  assert.match(main, /window\.addEventListener\('cp:objective-change', highlightNav\)/);
  assert.match(main, /window\.addEventListener\('cp:awards-change', highlightNav\)/);
  /* 顶栏几何裁决只统计可见导航项 */
  assert.match(main, /querySelectorAll\('a'\)\)\.filter\(function \(a\) \{ return !a\.hidden; \}\)/);
  /* 动态切换后重排 + 重新适配 + 通知高亮 */
  assert.match(main, /syncSectionLayout\(lastSectionData\);\s*\n\s*syncResponsiveGuard\(\);/);
  assert.match(main, /cp:objective-change/);
});

test('objective-switch.js：默认关闭，读取 /api/objective 后按 visible 开关；线路兼容 github.io', () => {
  const js = read('js/objective-switch.js');
  assert.match(js, /\/api\/objective/);
  assert.match(js, /shenge-work\.pages\.dev/);
  assert.match(js, /window\.setObjectiveVisible\(visible === true\)/);
  assert.match(js, /apply\(false\)/, '拿不到配置时回落关闭');
});

test('样式：状态字段隐藏后档案卡字段栅格收口（桌面末行两格并排 / 移动端单列补回分隔线）', () => {
  const css = read('css/style.css');
  /* 状态隐藏后是 8 项 = 4 行两列，末行「奖学金 / 方向」并排，不再让方向独占整行留空格子 */
  assert.match(css, /\.idcard-fields\.is-status-off \.field:nth-last-child\(2\),\s*\n\.idcard-fields\.is-status-off \.field:nth-last-child\(3\)\s*\{[^}]*border-bottom: none;/);
  assert.match(css, /\.idcard-fields\.is-status-off \.field:nth-last-child\(2\)\s*\{[^}]*border-right: none;/);
  assert.doesNotMatch(css, /\.idcard-fields\.is-status-off[^{]*\{[^}]*grid-column: 1 \/ -1/);
  /* 状态可见（9 项，奇数）时状态单独占末行，整行拉通 */
  assert.match(css, /\.idcard-fields:not\(\.is-status-off\) \.field-status\s*\{[^}]*grid-column: 1 \/ -1;/);
  /* 单列时只有真正的最后一项收底边，方向的上一项要补回分隔线 */
  assert.match(css, /@media \(max-width: 768px\)[\s\S]*?\.idcard-fields\.is-status-off \.field:nth-last-child\(3\)\s*\{[^}]*border-bottom: 2px solid/);
});

test('后台配置入口：旧静态控制台与 React 控制台都提供开关，接口与构建清单已收录', () => {
  const legacyHtml = read('admin/public/index.html');
  assert.match(legacyHtml, /id="objectiveChips"/);
  const legacyJs = read('admin/public/assets/admin.js');
  assert.match(legacyJs, /\/api\/admin\/objective/);
  assert.match(legacyJs, /data-objective="1"/);

  const reactTab = read('src/features/admin/tabs/ConfigTab.tsx');
  assert.match(reactTab, /求职意向板块/);
  assert.match(reactTab, /获奖证书板块/);
  assert.match(reactTab, /useSectionVisibility\('objective'\)/);
  assert.match(reactTab, /useSectionVisibility\('awards'\)/);
  assert.match(reactTab, /save\.mutate\(visible/);
  const queries = read('src/features/admin/queries.ts');
  assert.ok(queries.includes('`/api/admin/${section}`'));

  const build = read('scripts/pages-build.sh');
  for (const f of ['functions/api/objective.js', 'functions/api/admin/objective.js', 'js/objective-switch.js',
    'functions/api/awards.js', 'functions/api/admin/awards.js', 'js/awards-switch.js']) {
    assert.ok(build.includes(f), 'pages-build.sh 硬校验缺少 ' + f);
  }
});
