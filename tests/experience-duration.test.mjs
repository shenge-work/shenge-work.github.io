import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const ROOT = new URL('../', import.meta.url);
const read = (p) => readFileSync(new URL(p, ROOT), 'utf8');

test('公开产物与数据里不再出现「组织架构调整」', () => {
  for (const p of [
    'index.html', 'resume.html', 'variants/agent-2026.html',
    'data/site-data.json', 'data/site-data.js', 'functions/lib/site-data.js',
  ]) {
    assert.ok(!read(p).includes('组织架构调整'), `${p} 不应再出现该字眼`);
  }
});

test('工作经历时间后带按月份差计算的时长', () => {
  const resume = read('resume.html');
  for (const s of [
    '2026.01 — 07（6个月）',
    '2024.03 — 2025.11（1年8个月）',
    '2023.08 — 2024.01（5个月）',
    '2021.09 — 2023.06（1年9个月）',
  ]) {
    assert.ok(resume.includes(s), `resume.html 应包含 ${s}`);
  }
  assert.ok(read('variants/agent-2026.html').includes('2024.03 — 2025.11（1年8个月）'), '变体同样带时长');
  const data = JSON.parse(read('data/site-data.json'));
  /* 2026.12 起新增速境（在职）置顶；「至今」也是纯起止时间的合法形态 */
  assert.equal(data.experience[0].time, '2026.12 — 至今', '数据源只保留纯起止时间（在职条目）');
  assert.equal(data.experience[1].time, '2026.01 — 2026.07', '进门财经仍是纯起止时间');
  for (const e of data.experience) assert.ok(!/[（(]/.test(e.time), `time 里不应带括号注解：${e.time}`);
});

test('首页两条渲染线与简历渲染都调用统一时长函数', () => {
  assert.match(read('js/main.js'), /esc\(withDuration\(x\.time\)\)/, '运行时首页');
  assert.match(read('src/pages/index.astro'), /withDuration\(x\.time\)/, 'Astro 直出');
  assert.match(read('scripts/render_resume.mjs'), /withDuration\(e\.period\)/, '简历渲染');
});
