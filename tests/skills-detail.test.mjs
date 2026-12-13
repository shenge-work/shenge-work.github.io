/* 技能档案迁移测试：resume.skills → skills.detail + skills.html 详情页
   ──────────────────────────────────────────────────────────────────────
   背景：简历正文不再展示专业技能段（版面让给经历与项目），同一份内容迁往
   data/site-data.json → skills.detail，由 skills.html 详情页承载；主页
   SEC.04 能力卡整卡可点进详情页（detailId 锚点定位）。
   ────────────────────────────────────────────────────────────────────── */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const ROOT = new URL('../', import.meta.url);
const read = (p) => readFileSync(new URL(p, ROOT), 'utf8');

const data = JSON.parse(read('data/site-data.json'));
const sk = data.skills || {};

test('数据：resume.skills 已迁空，skills.detail 承接全部技能组', () => {
  assert.equal(data.resume.skills, undefined, 'resume.skills 应已迁走，不再留在简历数据块里');
  assert.ok(Array.isArray(sk.detail) && sk.detail.length >= 3, 'skills.detail 至少 3 组');
  sk.detail.forEach((s) => {
    assert.ok(s.id, 'detail 每组要有锚点 id');
    assert.ok(s.name && s.main, 'detail 每组要有 name / main');
  });
  /* 内容不删：迁移前后字段一字不差（抽查首组与末组的关键内容） */
  assert.equal(sk.detail[0].id, 'skill-01');
  assert.match(sk.detail[0].main, /Deep Agents/);
  assert.match(sk.detail[sk.detail.length - 1].main, /Golang/);
});

test('数据：主页能力卡 detailId 都指向真实档案锚点', () => {
  const ids = new Set(sk.detail.map((s) => s.id));
  (sk.rows || []).forEach((r) => {
    assert.ok(!r.detailId || ids.has(r.detailId), `rows「${r.name}」的 detailId=${r.detailId} 必须存在于 detail`);
  });
});

test('resume.html：不再渲染专业技能段，段编号 01–04 连续', () => {
  const html = read('resume.html');
  assert.ok(!html.includes('class="skill-cat"'), 'skill-cat 标记应已移除');
  assert.ok(!html.includes('<h2>专业技能</h2>'), '简历正文不应再有专业技能标题');
  const nos = [...html.matchAll(/<span class="sec-no">(\d+)<\/span><h2>([^<]+)<\/h2>/g)].map((m) => m[1] + '=' + m[2]);
  assert.deepEqual(nos, ['01=个人简介', '02=工作经历', '03=项目经历', '04=教育经历'], '段编号');
});

test('skills.html：五组档案全量直出，锚点与 detail id 一致', () => {
  const html = read('skills.html');
  assert.match(html, /AUTO-GENERATED FILE — 请勿手改/);
  sk.detail.forEach((s) => {
    assert.ok(html.includes(`id="${s.id}"`), `缺少锚点 ${s.id}`);
    assert.ok(html.includes(s.name), `缺少技能组名 ${s.name}`);
  });
  assert.match(html, /skills\.detail/, '生成物注释应标注真相源');
  /* 锚点卡片可从主页 #skill-01 直接定位 */
  assert.match(html, /\.sk-cat:target/, '目标卡片应有 :target 高亮反馈');
});

test('主页两条线：能力卡整卡可点，href 带档案锚点', () => {
  const main = read('js/main.js');
  assert.match(main, /cap-link/, 'main.js 应渲染 .cap-link 覆盖层');
  assert.match(main, /skills\.html' \+ \(r\.detailId \? '#' \+ r\.detailId/, 'main.js 应用 detailId 拼锚点');
  const astro = read('src/pages/index.astro');
  assert.match(astro, /class="cap-link"/, 'Astro 线同样要有 cap-link');
  assert.match(astro, /skills\.html\$\{r\.detailId \? '#' \+ r\.detailId/, 'Astro 线同样要拼锚点');
  const css = read('css/style.css');
  assert.match(css, /\.cap-link \{ position: absolute/, '覆盖层样式');
  assert.match(css, /a\.cap-ref \{ position: relative; z-index: 2/, '外链要盖住覆盖层保持独立可点');
});

test('Astro 线：skills.astro 与根目录 skills.html 同源单源', () => {
  const astro = read('src/pages/skills.astro');
  assert.match(astro, /render_skills_detail\.mjs/, 'Astro 页应复用同一个 render()');
  assert.match(astro, /skills-detail\.template\.html/, 'Astro 页应读同一份模板');
});

test('构建混排：skills.html 已进 REACT_MIGRATED_PAGES 清单', () => {
  const sh = read('scripts/pages-build.sh');
  assert.match(sh, /REACT_MIGRATED_PAGES=.*skills\.html/, 'pages-build.sh 混排清单应包含 skills.html');
});

test('sitemap：skills.html 已收录', () => {
  const xml = read('sitemap.xml');
  assert.match(xml, /<loc>https:\/\/chenpeisheng\.cn\/skills\.html<\/loc>/);
});
