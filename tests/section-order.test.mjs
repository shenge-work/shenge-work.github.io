import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const ROOT = new URL('../', import.meta.url);
const read = (p) => readFileSync(new URL(p, ROOT), 'utf8');

const EXPECT = 'about,projects,experience,skills,education,awards,objective,contact,wall';

test('静态首页：导航与 DOM 都是 工作经历 → 专业技能', () => {
  const html = read('index.html');
  const nav = [...html.matchAll(/data-sec="([a-z]+)"/g)].map((m) => m[1]).join(',');
  assert.equal(nav, EXPECT, '导航顺序');
  const ids = [...html.matchAll(/<section class="section[^"]*" id="([a-z]+)"/g)].map((m) => m[1]).join(',');
  assert.equal(ids, EXPECT, '板块顺序');
  const expIdx = html.indexOf('id="experience"');
  const skillIdx = html.indexOf('id="skills"');
  assert.ok(expIdx > 0 && skillIdx > expIdx, '工作经历应排在专业技能之前');
});

test('Astro 首页与运行时高亮使用同一顺序', () => {
  const astro = read('src/pages/index.astro');
  assert.match(astro, new RegExp(`const ORDER = \\['about', 'projects', 'experience', 'skills'`));
  const expIdx = astro.indexOf('id="experience"');
  const skillIdx = astro.indexOf('id="skills"');
  assert.ok(expIdx > 0 && skillIdx > expIdx, 'Astro 模板中工作经历应在专业技能之前');
  const main = read('js/main.js');
  assert.match(main, new RegExp(`var sections = \\['about', 'projects', 'experience', 'skills'`));
});
