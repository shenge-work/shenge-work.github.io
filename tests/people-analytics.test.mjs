/* 页脚「推荐的人」转化埋点：曝光分母 + 点击分子
   ──────────────────────────────────────────────────────────────
   这块的意义是回答「推荐位到底有没有导流」：
     people_impression  卡片 50% 进视口停 1 秒（每人每次会话一次）
     people_click       点卡片跳出去，带 person / rank / host
   CTR = people_click / people_impression，两个事件必须成对存在，
   否则分母没了就只剩一个孤零零的点击数，看不出转化。

   jsdom 没有 IntersectionObserver，正好覆盖「老浏览器退化路径」：
   进页面即计曝光。去重逻辑用同人两张卡片验证（重绘/重复渲染不该加分母）。 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';

const SRC = readFileSync(new URL('../js/analytics.js', import.meta.url), 'utf8');

const CARD_A = `
  <a class="fp-card" href="https://resume.nodetime.top" data-person="杨胜" data-person-rank="1"
     target="_blank" rel="noopener noreferrer">
    <span class="fp-name">杨胜</span><span class="fp-role">AI 应用架构师</span>
  </a>`;
const CARD_B = `
  <a class="fp-card" href="https://www.example.com/x" data-person="李某某" data-person-rank="2"
     target="_blank" rel="noopener noreferrer">
    <span class="fp-name">李某某</span>
  </a>`;

function boot(cardsHtml) {
  const dom = new JSDOM(
    `<!doctype html><html><body>
       <div class="proj-card" data-proj="AegisLoop"><span>项目</span></div>
       <div id="peopleGrid">${cardsHtml}</div>
     </body></html>`,
    { url: 'https://chenpeisheng.cn/', runScripts: 'outside-only', pretendToBeVisual: true }
  );
  const { window } = dom;
  const events = [];
  window.umami = { track: (name, data) => events.push({ name, data: data || {} }) };
  /* 外链点击会触发 jsdom 的导航警告，这里只拦默认行为，不影响埋点断言 */
  window.addEventListener('click', (e) => e.preventDefault());
  window.eval(SRC);
  return { window, events };
}

function click(window, el) {
  el.dispatchEvent(new window.MouseEvent('click', { bubbles: true, cancelable: true }));
}

function of(events, name) {
  return events.filter((e) => e.name === name);
}

test('卡片曝光：每张记一次 people_impression，带 person/rank/host/total', () => {
  const { events } = boot(CARD_A + CARD_B);
  const imp = of(events, 'people_impression');
  assert.equal(imp.length, 2, '两张卡片各记一次曝光');
  assert.deepEqual({ ...imp[0].data }, {
    person: '杨胜',
    rank: '1',
    host: 'resume.nodetime.top',
    total: '2',
  });
  assert.equal(imp[1].data.person, '李某某');
  assert.equal(imp[1].data.host, 'example.com', 'www. 前缀应剥掉，便于按域名聚合');
});

test('同一人重复渲染不重复计曝光（分母不能被重绘灌水）', () => {
  const { events } = boot(CARD_A + CARD_A);
  assert.equal(of(events, 'people_impression').length, 1);
});

test('点击卡片：发 people_click 细分事件，同时保留 outbound 总量', () => {
  const { window, events } = boot(CARD_A + CARD_B);
  click(window, window.document.querySelector('.fp-card'));

  const hit = of(events, 'people_click');
  assert.equal(hit.length, 1);
  assert.equal(hit[0].data.person, '杨胜');
  assert.equal(hit[0].data.rank, '1');
  assert.equal(hit[0].data.host, 'resume.nodetime.top');

  const out = of(events, 'outbound');
  assert.equal(out.length, 1, '推荐的人点击仍计入站外链接总量，老曲线不断档');
  assert.equal(out[0].data.host, 'resume.nodetime.top');
});

test('点卡片内层元素也能命中；点项目卡片不会误报成推荐位点击', () => {
  const { window, events } = boot(CARD_A);
  click(window, window.document.querySelector('.fp-role'));
  assert.equal(of(events, 'people_click').length, 1);

  click(window, window.document.querySelector('.proj-card'));
  assert.equal(of(events, 'people_click').length, 1, '项目卡片只发 project_open');
  assert.equal(of(events, 'project_open').length, 1);
});

test('缺 data-person 时退化用卡片文本，仍能归因', () => {
  const html = '<a class="fp-card" href="https://x.test/a">王五</a>';
  const { events } = boot(html);
  const imp = of(events, 'people_impression');
  assert.equal(imp.length, 1);
  assert.equal(imp[0].data.person, '王五');
  assert.equal(imp[0].data.rank, '');
});

test('名单为空：不发任何推荐位事件，也不报错', () => {
  const { events } = boot('');
  assert.equal(of(events, 'people_impression').length, 0);
  assert.equal(of(events, 'people_click').length, 0);
  assert.equal(of(events, 'page_kind').length, 1, '其余埋点照常');
});

/* 版本串：两个渲染入口共用同一个缓存键，改代码忘 bump 会让老 HTML 继续跑老 JS */
test('analytics.js / main.js 的 ?v= 在全站入口保持一致', () => {
  const root = new URL('..', import.meta.url);
  const files = ['index.html', 'src/pages/index.astro', 'templates/resume.template.html'];
  const versions = new Map();
  for (const f of files) {
    const text = readFileSync(new URL(f, root), 'utf8');
    for (const m of text.matchAll(/js\/(analytics|main)\.js\?v=([0-9a-z]+)/g)) {
      const key = m[1];
      if (!versions.has(key)) versions.set(key, new Set());
      versions.get(key).add(m[2]);
    }
  }
  for (const [name, set] of versions) {
    assert.equal(set.size, 1, `${name}.js 版本串不一致：${[...set].join(' / ')}`);
  }
  assert.ok(versions.get('analytics'), '入口里应能找到 analytics.js 引用');
  assert.ok(versions.get('main'), '入口里应能找到 main.js 引用');
});
