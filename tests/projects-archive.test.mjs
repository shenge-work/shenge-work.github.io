/**
 * 项目档案库（projects.html）契约测试
 *
 * 背景：首页 SEC.02 的横向轨道只放精选项目；「项目作品」标题点击进入
 * projects.html 看全量（企业项目 + 个人作品），卡片与首页同款，支持筛选与分页。
 * 这里从产物侧兜住三件容易回归的事：
 *   1. 首页入口还在（标题链接 + 轨道说明里的备用入口）；
 *   2. 精选口径一致：数据里的 featured 字段、main.js 与 Astro 都按同一规则过滤；
 *   3. 档案库页的分页 / 筛选 / 详情弹窗依赖的节点与脚本齐全，卡片链接不落空。
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';

const ROOT = new URL('../', import.meta.url);
const read = (p) => readFileSync(new URL(p, ROOT), 'utf8');
const exists = (p) => existsSync(new URL(p, ROOT));

const data = JSON.parse(read('data/site-data.json'));
const archiveHtml = read('projects.html');
const archiveJs = read('js/projects-archive.js');

test('首页「项目作品」标题可点，跳到完整档案库', () => {
  for (const page of ['index.html', 'src/pages/index.astro']) {
    const src = read(page);
    assert.match(
      src,
      /<h2 class="section-title"><a class="section-title-link" href="projects\.html"[^>]*>项目作品<\/a>/,
      `${page} 的标题文字应是指向 projects.html 的链接`,
    );
    assert.match(src, /class="proj-hint-all" href="projects\.html"/, `${page} 轨道说明里应有全量入口`);
  }
  /* 标题链接要能通过键盘聚焦，样式里必须有可见焦点环 */
  assert.match(read('css/style.css'), /\.section-title-link:focus-visible\s*\{[^}]*outline:/);
});

test('精选口径：数据有 featured，运行时与 Astro 同步过滤', () => {
  const all = [...data.projects, ...data.works];
  assert.ok(all.length >= 10, '项目 + 作品总量应足够撑起分页');
  for (const item of all) {
    assert.equal(typeof item.featured, 'boolean', `${item.no} 缺少布尔型 featured`);
  }
  const picks = all.filter((x) => x.featured !== false);
  assert.ok(picks.length > 0, '至少要有精选项目');
  assert.ok(picks.length < all.length, '必须存在未精选项目，档案库与首页才有差异');

  const main = read('js/main.js');
  assert.match(main, /function isFeatured\(item\)\s*\{\s*return item\.featured !== false;/, '运行时精选判定');
  assert.match(main, /window\.__PROJECTS__ = \(d\.projects \|\| \[\]\)\.filter\(isFeatured\)/, '企业项目按精选过滤');
  assert.match(main, /\(d\.works \|\| \[\]\)\.filter\(isFeatured\)\.map/, '个人作品按精选过滤');

  const astro = read('src/pages/index.astro');
  assert.match(astro, /\(d\.projects \|\| \[\]\)\.filter\(\(p\) => p\.featured !== false\)/, 'Astro 企业项目过滤');
  assert.match(astro, /\(d\.works \|\| \[\]\)\.filter\(\(w\) => w\.featured !== false\)/, 'Astro 作品过滤');

  /* 数据快照 data/site-data.js 必须也带上 featured，否则线上读到旧快照等于没过滤 */
  assert.match(read('data/site-data.js'), /"featured": false/, 'JS 快照应包含精选标记');
});

test('档案库页面：结构、脚本、详情弹窗齐全', () => {
  assert.ok(exists('projects.html'), 'projects.html 必须存在');
  assert.match(archiveHtml, /<title>项目档案库[^<]*<\/title>/);
  assert.match(archiveHtml, /rel="canonical" href="https:\/\/chenpeisheng\.cn\/projects\.html"/);
  assert.match(archiveHtml, /id="archiveGrid"/, '卡片网格容器');
  assert.match(archiveHtml, /id="archivePager"/, '分页容器');
  assert.match(archiveHtml, /id="archiveFilters"/, '筛选容器');
  assert.match(archiveHtml, /data-filter="all"/);
  assert.match(archiveHtml, /data-filter="pick"/);
  assert.match(archiveHtml, /data-filter="company"/);
  assert.match(archiveHtml, /data-filter="work"/);
  assert.match(archiveHtml, /id="projModal"/, '企业项目详情弹窗');
  assert.match(archiveHtml, /js\/projects-archive\.js\?v=/, '应加载档案库脚本');
  assert.ok(archiveHtml.indexOf('data/site-data.js') < archiveHtml.indexOf('js/projects-archive.js'), '数据必须先于渲染脚本');
  assert.ok(exists('css/projects-archive.css'), '应有独立页样式');
});

test('档案库卡片与首页同构，作品链接指向真实案例页', () => {
  assert.match(archiveJs, /class="proj-card" data-archive-proj=/, '企业项目卡复用 .proj-card');
  assert.match(archiveJs, /class="proj-card work-card/, '作品卡复用 .proj-card.work-card');
  assert.match(archiveJs, /work-cover-img/, '作品封面图');
  assert.match(archiveJs, /work-cover-fallback/, '封面缺图时退回排版封面');
  assert.match(archiveJs, /work\/' \+ escA\(w\.detailId\) \+ '\.html'/, '作品卡指向 work/<id>.html');

  for (const w of data.works) {
    if (!w.detailId) continue;
    assert.ok(exists(`work/${w.detailId}.html`), `作品 ${w.no} 的案例页 work/${w.detailId}.html 不存在`);
  }
  /* 样式复用：档案库页必须引入整站样式表，卡片视觉才与首页一致 */
  assert.match(archiveHtml, /href="css\/style\.css\?v=/);
});

test('分页契约：每页 6 张、页码与 URL 状态同步、边界钳制', () => {
  assert.match(archiveJs, /var PAGE_SIZE = 6;/, '每页条数');
  assert.match(archiveJs, /Math\.ceil\(filtered\.length \/ PAGE_SIZE\)/, '总页数按筛选结果计算');
  assert.match(archiveJs, /filtered\.slice\(start, start \+ PAGE_SIZE\)/, '只渲染当前页');
  assert.match(archiveJs, /q\.set\('f', state\.filter\)/, '筛选写进 URL');
  assert.match(archiveJs, /q\.set\('p', String\(state\.page\)\)/, '页码写进 URL');
  assert.match(archiveJs, /history\.replaceState/, '用 replaceState 同步，不污染后退栈');
  assert.match(archiveJs, /if \(state\.page > pages\) state\.page = pages;/, '页码越界时回落到末页');
  assert.match(archiveJs, /aria-current="page"/, '当前页码要可识别');
  assert.match(archiveJs, /上一页/, '上一页按钮');
  assert.match(archiveJs, /下一页/, '下一页按钮');
  assert.match(archiveJs, /state\.page = 1;/, '切换筛选回到第一页');

  /* 分页控件样式：当前页与禁用态都要有区分 */
  const css = read('css/projects-archive.css');
  assert.match(css, /\.archive-pager button\[aria-current="page"\]/);
  assert.match(css, /\.archive-pager button:disabled/);
  assert.match(css, /\.archive-grid \.proj-card/, '网格里覆写轨道卡片的旋转');
});

test('规划中作品上锁：档案库引入锁核心库与适配层，预告卡挂 upcoming 锁', () => {
  assert.match(archiveHtml, /href="css\/crypto-lock\.css\?v=/);
  assert.match(archiveHtml, /src="js\/crypto-lock\.js\?v=/);
  assert.match(archiveHtml, /src="js\/skills-lock\.js\?v=/);
  /* 核心库先于适配层加载（适配层依赖 window.CryptoLock） */
  assert.ok(
    archiveHtml.indexOf('js/crypto-lock.js') < archiveHtml.indexOf('js/skills-lock.js'),
    'crypto-lock 核心库必须先于 skills-lock 适配层加载',
  );

  const skillsLock = read('js/skills-lock.js');
  assert.match(skillsLock, /id:\s*'upcoming'/, '适配层应声明 upcoming 规划中作品锁');
  assert.match(skillsLock, /querySelectorAll\('\.work-upcoming'\)/, 'upcoming 锁挂载所有预告卡');
});

test('站点地图收录档案库页；构建脚本无需白名单', () => {
  assert.match(read('sitemap.xml'), /<loc>https:\/\/chenpeisheng\.cn\/projects\.html<\/loc>/);
  const build = read('scripts/pages-build.sh');
  assert.match(build, /for f in \*\.html/, '根目录独立页自动收集');
  assert.ok(!/projects\.html/.test(build), '新页面不该需要改构建白名单');
});