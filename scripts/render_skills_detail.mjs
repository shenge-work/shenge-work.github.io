#!/usr/bin/env node
/* ──────────────────────────────────────────────────────────────────────
   技能详情页生成器 · render_skills_detail.mjs
   ──────────────────────────────────────────────────────────────────────
   真相源：data/site-data.json → skills.detail（原 resume.skills 迁移而来，
           简历正文不再渲染技能段，完整内容由本页承载）
   模板：  templates/skills-detail.template.html（页面壳层 + 本页专属样式）
   生成物：skills.html（AUTO-GENERATED，禁止手改）

   用法：
     node scripts/render_skills_detail.mjs           写盘
     node scripts/render_skills_detail.mjs --check   只比对，不写盘；有漂移退出码 1
     node scripts/render_skills_detail.mjs --stdout  打到标准输出（调试用）

   规则：
     · 只替换模板里的 {{SKILLS_*}} 与 {{STYLE_VER}} 占位，模板其余部分逐字保留。
     · 名称等事实字段 HTML 转义；main / sub 是数据里预写好的富文本（与简历
       bullet 同一信任级别），原样输出。
   ────────────────────────────────────────────────────────────────────── */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const DATA_FILE = resolve(ROOT, 'data/site-data.json');
const TEMPLATE_FILE = resolve(ROOT, 'templates/skills-detail.template.html');
const OUTPUT_FILE = resolve(ROOT, 'skills.html');

/* 缓存版本：css/style.css 有改动时同步 bump（主页 index.html 用同一版本号） */
const STYLE_VER = '20261214a';

const BANNER = [
  '<!-- AUTO-GENERATED FILE — 请勿手改 -->',
  '<!-- 真相源：data/site-data.json → skills.detail；模板：templates/skills-detail.template.html -->',
  '<!-- 重新生成：node scripts/render_skills_detail.mjs；漂移检查：node scripts/validate_content.mjs -->',
].join('\n');

const esc = (s) => String(s == null ? '' : s)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;').replace(/'/g, '&#39;');

const raw = (s) => String(s == null ? '' : s);

/* 档案编号：skill-01 → SK-01；数据没写 id 时退回序号 */
function catNo(s, i) {
  const m = String(s.id || '').match(/(\d+)$/);
  const n = m ? m[1] : String(i + 1).padStart(2, '0');
  return 'SK-' + n;
}

function renderBody(sk) {
  const cats = sk.detail || [];
  return cats.map((s, i) => [
    `    <article class="sk-cat" id="${esc(s.id || 'skill-' + (i + 1))}">`,
    '      <div class="sk-cat-head">',
    `        <span class="sk-cat-no" aria-hidden="true">${esc(catNo(s, i))}</span>`,
    `        <h3 class="sk-cat-name">${esc(s.name)}</h3>`,
    `        <a class="sk-cat-top" href="#sktop" aria-label="回到顶部">↑ TOP</a>`,
    '      </div>',
    `      <p class="sk-row-main">${raw(s.main)}</p>`,
    `      <p class="sk-row-sub">${raw(s.sub)}</p>`,
    '    </article>',
  ].join('\n')).join('\n\n');
}

function render(data, templateText) {
  const sk = data && data.skills;
  if (!sk || !sk.detail || !sk.detail.length) throw new Error('data/site-data.json 缺少 skills.detail');
  if (templateText == null) templateText = readFileSync(TEMPLATE_FILE, 'utf8');
  const out = String(templateText)
    .replace('{{STYLE_VER}}', () => STYLE_VER)
    .replace('{{SKILLS_COUNT}}', () => String(sk.detail.length))
    .replace('{{SKILLS_NOTE}}', () => esc(sk.note || ''))
    .replace('{{SKILLS_BODY}}', () => renderBody(sk));
  if (out.includes('{{SKILLS_') || out.includes('{{STYLE_VER')) throw new Error('模板里还有未替换的 {{SKILLS_*}} / {{STYLE_VER}} 占位');
  return out.replace('<!DOCTYPE html>\n', '<!DOCTYPE html>\n' + BANNER + '\n');
}

export { render };

function main() {
  const args = process.argv.slice(2);
  const data = JSON.parse(readFileSync(DATA_FILE, 'utf8'));
  const html = render(data);

  if (args.includes('--stdout')) {
    process.stdout.write(html);
  } else if (args.includes('--check')) {
    let current = '';
    try { current = readFileSync(OUTPUT_FILE, 'utf8'); } catch (e) { /* 文件缺失也算漂移 */ }
    if (current === html) {
      console.log('[render_skills_detail] skills.html 与数据一致 ✓');
    } else {
      console.error('[render_skills_detail] skills.html 与 data/site-data.json 不一致，请运行 node scripts/render_skills_detail.mjs');
      process.exit(1);
    }
  } else {
    writeFileSync(OUTPUT_FILE, html);
    console.log('[render_skills_detail] 已生成 skills.html（' + Buffer.byteLength(html) + ' bytes）');
  }
}

const invokedDirectly = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (invokedDirectly) main();
