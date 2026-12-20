/* SEO 头信息契约：sitemap 声明的页面必须自带完整的 canonical / OG / Twitter 卡片。
   ──────────────────────────────────────────────────────────────
   背景：2026-12-06 巡检发现 jd.html 完全没有 canonical 与 OG（分享出去是空白卡），
   work/*.html 有 twitter:card=summary_large_image 却没有 twitter:image（空图卡），
   sitemap 也没收录 jd.html。这类缺失不会报错、不会挂页面，只能靠测试钉住。

   判定口径：
     · sitemap.xml 里的每个 URL = 「希望被收录的页面」，必须 canonical 自指 + OG 完整；
     · robots=noindex 的页面（公司/学校/404）反过来不许出现在 sitemap 里；
     · og:image 必须指向真实存在的本地文件（避免图片改名后分享卡静默变空）。
   ────────────────────────────────────────────────────────────── */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const ORIGIN = 'https://chenpeisheng.cn';

const read = (p) => readFileSync(resolve(ROOT, p), 'utf8');
const head = (html) => {
  const i = html.indexOf('</head>');
  return i === -1 ? html : html.slice(0, i);
};
const metaOf = (html, attr, name) => {
  const re = new RegExp(`<meta\\s+${attr}="${name}"\\s+content="([^"]*)"`, 'i');
  const m = head(html).match(re);
  return m ? m[1] : '';
};
const linkOf = (html, rel) => {
  const re = new RegExp(`<link\\s+rel="${rel}"\\s+href="([^"]*)"`, 'i');
  const m = head(html).match(re);
  return m ? m[1] : '';
};

/* sitemap URL → 仓库里的源文件（构建产物 dist/ 不入库，只能查源） */
function sourceOf(loc) {
  const path = loc.replace(ORIGIN, '');
  if (path === '/' || path === '') return 'index.html';
  return path.slice(1) + '.html';
}

const sitemapLocs = () =>
  [...read('sitemap.xml').matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1].trim());

test('sitemap 里的每个页面都有自指 canonical 与完整 OG/Twitter 卡片', () => {
  const locs = sitemapLocs();
  assert.ok(locs.length >= 6, 'sitemap 至少包含首页/简历/JD/案例页');
  for (const loc of locs) {
    assert.equal(new URL(loc).origin, ORIGIN);
    assert.ok(!loc.endsWith('.html'), `${loc} 应指向 Cloudflare 无跳转地址`);
    const src = sourceOf(loc);
    assert.ok(existsSync(resolve(ROOT, src)), `sitemap 里的 ${loc} 找不到对应源文件 ${src}`);
    const html = read(src);

    assert.equal(linkOf(html, 'canonical'), loc, `${src} 的 canonical 应自指 ${loc}`);
    assert.equal(metaOf(html, 'property', 'og:url'), loc, `${src} 的 og:url 应自指 ${loc}`);
    assert.ok(metaOf(html, 'property', 'og:title'), `${src} 缺 og:title`);
    assert.ok(metaOf(html, 'property', 'og:description'), `${src} 缺 og:description`);
    assert.ok(metaOf(html, 'property', 'og:type'), `${src} 缺 og:type`);

    const ogImage = metaOf(html, 'property', 'og:image');
    assert.ok(ogImage.startsWith(ORIGIN + '/'), `${src} 的 og:image 必须是绝对地址：${ogImage}`);
    assert.equal(metaOf(html, 'name', 'twitter:card'), 'summary_large_image', `${src} 缺 twitter:card`);
    assert.equal(metaOf(html, 'name', 'twitter:image'), ogImage, `${src} 的 twitter:image 应与 og:image 一致`);

    // 图片真的存在（去掉 ?v= 缓存键与百分号编码）
    const rel = decodeURIComponent(ogImage.replace(ORIGIN + '/', '').split('?')[0]);
    assert.ok(existsSync(resolve(ROOT, rel)), `${src} 的 og:image 指向不存在的文件 ${rel}`);
  }
});

test('noindex 页面不得出现在 sitemap 里', () => {
  const locs = sitemapLocs();
  for (const p of ['company.html', 'school.html', '404.html']) {
    const html = read(p);
    assert.match(
      metaOf(html, 'name', 'robots'),
      /noindex/i,
      `${p} 应保留 noindex（含学历核验/任职佐证等受控内容）`,
    );
    assert.ok(!locs.map(sourceOf).includes(p), `${p} 是 noindex，不该进 sitemap`);
  }
});

test('案例页模板自带 OG 图（新增案例不会再出现空图卡）', () => {
  const tpl = read('templates/work-detail.template.html');
  assert.match(tpl, /og:image" content="\{\{WORK_OG_IMAGE\}\}"/);
  assert.match(tpl, /twitter:image" content="\{\{WORK_OG_IMAGE\}\}"/);
  assert.match(tpl, /og:site_name/);
});
