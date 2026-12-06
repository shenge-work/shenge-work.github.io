/**
 * 作品案例页站内链接契约测试
 *
 * 背景：work/<id>.html 由 scripts/render_work_details.mjs 生成，页面位于
 * 站点 /work/ 下一层。data/work-details.json 里的站内链接按「站点根相对」
 * 书写（如 resume.html），若渲染时原样输出，浏览器会解析成
 * /work/resume.html → 线上 404（2026-12-06 实际发生过：4 个案例页的
 * 「网页简历」按钮全部打不开）。
 *
 * 本测试直接对生成物做静态解析：所有站内相对链接都必须落在仓库里真实
 * 存在的文件上，从产物侧兜住这类路径错误。
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve, join } from 'node:path';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const WORK_DIR = join(ROOT, 'work');

const pages = readdirSync(WORK_DIR).filter((f) => f.endsWith('.html'));

function attrLinks(html) {
  const out = [];
  for (const m of html.matchAll(/(?:href|src)="([^"]*)"/g)) out.push(m[1].trim());
  return out;
}

test('work/*.html 存在且非空', () => {
  assert.ok(pages.length > 0, 'work/ 下没有案例页');
  for (const p of pages) {
    assert.ok(readFileSync(join(WORK_DIR, p), 'utf8').length > 2000, `${p} 内容过短，疑似渲染失败`);
  }
});

test('案例页所有站内相对链接都指向真实存在的文件', () => {
  const broken = [];
  for (const p of pages) {
    const html = readFileSync(join(WORK_DIR, p), 'utf8');
    for (const raw of attrLinks(html)) {
      if (!raw || raw.startsWith('#')) continue;
      // 外链 / 协议链接 / 锚点脚本一律跳过
      if (/^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(raw)) continue;
      const target = raw.split('#')[0].split('?')[0];
      if (!target) continue;
      const abs = target.startsWith('/')
        ? join(ROOT, target.slice(1))
        : resolve(WORK_DIR, target);
      const ok = existsSync(abs) || existsSync(join(abs, 'index.html'));
      if (!ok) broken.push(`${p} → ${raw}`);
    }
  }
  assert.deepEqual(broken, [], '案例页存在打不开的站内链接：\n' + broken.join('\n'));
});

test('案例页的「简历」入口必须回到站点根目录的 resume.html', () => {
  for (const p of pages) {
    const html = readFileSync(join(WORK_DIR, p), 'utf8');
    // 允许 ../resume.html 或 /resume.html；不允许裸 resume.html
    assert.doesNotMatch(
      html,
      /href="resume\.html"/,
      `${p} 里的简历链接是相对 /work/ 解析的裸路径，会 404；渲染器应补 ../`,
    );
  }
});
