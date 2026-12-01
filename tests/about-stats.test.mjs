/* 「关于」统计条与真实经历的勾稽护栏 —— 只防硬冲突，不管措辞
   ──────────────────────────────────────────────────────────────
   背景：主页 about.stats 曾写「5 段企业经历」，而经验板块只列了 4 家公司。
   这类数字漂移用户一眼就能看出来，且主页 / 简历 / AI 数字分身（RAG 切片
   由 about.stats 拼出）会同时说错，所以在 CI 里钉一道。
   ────────────────────────────────────────────────────────────── */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const site = JSON.parse(readFileSync(new URL('../data/site-data.json', import.meta.url), 'utf8'));

test('「段企业经历」必须等于经验板块实际列出的公司数', () => {
  const stat = (site.about?.stats || []).find((s) => String(s.label).includes('企业经历'));
  assert.ok(stat, 'about.stats 里找不到「企业经历」统计项');
  const companies = (site.experience || []).filter((e) => e && e.company);
  assert.equal(
    Number(stat.count),
    companies.length,
    `about.stats 说 ${stat.count} 段企业经历，但经验板块只有 ${companies.length} 家：` +
      companies.map((e) => e.company).join('、'),
  );
});

test('经验板块每条经历都要有公司名与时间，否则计数口径会虚高', () => {
  for (const [i, e] of (site.experience || []).entries()) {
    assert.ok(e.company && String(e.company).trim(), `第 ${i + 1} 条经历缺 company`);
    assert.ok(e.time && String(e.time).trim(), `第 ${i + 1} 条经历缺 time`);
  }
});
