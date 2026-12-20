#!/usr/bin/env node
/** 双入口布局与键盘回归。与 m3 / m4 共用仓库根目录 :8878 和构建产物 :8879。 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { chromium } from 'playwright';

const bases = [process.env.OLD_BASE || 'http://127.0.0.1:8878', process.env.NEW_BASE || 'http://127.0.0.1:8879'];
const site = JSON.parse(readFileSync(new URL('../../data/site-data.json', import.meta.url), 'utf8'));
const employers = [...new Set(site.experience.map(x => x.profileId).filter(Boolean))];
const sitemap = readFileSync(new URL('../../sitemap.xml', import.meta.url), 'utf8');
const urls = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => new URL(m[1]));
const browser = await chromium.launch({ channel: 'chrome' });

// 阻止真实外跳；子链接的 Enter 应生成原生 click，而不是被父卡片拿去开弹窗或案例。
async function checkLink(page, selector) {
  const link = page.locator(selector).first();
  await link.evaluate(el => el.addEventListener('click', e => {
    e.preventDefault();
    el.dataset.activated = 'true';
  }, { once: true }));
  await link.press('Enter');
  assert.equal(await link.getAttribute('data-activated'), 'true', selector);
  assert.equal(await page.locator('#projModal').isHidden(), true);
}

try {
  for (const base of bases) {
    const page = await browser.newPage({ viewport: { width: 320, height: 740 } });
    page.setDefaultTimeout(8000);
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('response', res => {
      const { origin, pathname } = new URL(res.url());
      if (origin === base && !pathname.startsWith('/api/') && res.status() >= 400) errors.push(pathname);
    });
    await page.route('**/*', route => new URL(route.request().url()).origin === base ? route.continue() : route.abort());
    const open = path => page.goto(`${base}/${path}.html?assetcdn=0`, { waitUntil: 'load' });
    for (const url of urls) {
      await open(url.pathname.slice(1) || 'index');
      assert.equal(await page.locator('link[rel=canonical]').getAttribute('href'), url.href);
      assert.equal(await page.locator('meta[property="og:url"]').getAttribute('content'), url.href);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${url} 小屏横向溢出`);
    }
    await open('company');
    await page.locator('.cp-list-card').first().waitFor();
    const work = await page.locator('.cp-list-card:has(.is-work)').evaluateAll(links => links.map(a => new URL(a.href).searchParams.get('c')));
    assert.deepEqual(work, employers);
    for (const width of [320, 390, 768, 1280]) {
      await page.setViewportSize({ width, height: 800 });
      const fits = await page.locator('.cp-list-oneline').evaluateAll(els => els.length && els.every(el => {
        const style = getComputedStyle(el);
        return style.display === 'block' && style.textOverflow === 'ellipsis' && style.overflow === 'hidden' &&
          el.getBoundingClientRect().right <= el.closest('a').getBoundingClientRect().right;
      }));
      assert.ok(fits, `${width}px 公司简介溢出`);
    }
    await open('projects');
    await checkLink(page, '[data-archive-proj] .proj-link');
    await page.getByRole('button', { name: /下一页/ }).click();
    assert.equal(new URL(page.url()).searchParams.get('p'), '2');
    await page.locator('[data-filter=work]').click();
    assert.equal(new URL(page.url()).searchParams.get('p'), '1');
    await checkLink(page, '[data-work-link] .proj-link');
    await open('index');
    await page.locator('#worksScroller.js-marquee').focus();
    await page.keyboard.press('Tab');
    await page.waitForFunction(() => document.activeElement.matches('.proj-card'));
    const track = page.locator('#worksGrid');
    const position = await track.evaluate(el => el.style.transform);
    await page.waitForTimeout(300);
    assert.equal(await track.evaluate(el => el.style.transform), position, 'Tab 浏览时轨道应暂停');
    await checkLink(page, '[data-proj] .proj-link');
    await checkLink(page, '[data-work] .proj-link');
    assert.ok(await page.evaluate(() => {
      const r = document.activeElement.getBoundingClientRect();
      return r.left >= 0 && r.right <= innerWidth;
    }), '远端作品的键盘焦点应在视口内');
    assert.deepEqual(errors, []);
    console.log(`✓ ${base}：${urls.length} 个收录页、公司分组与省略、项目翻页筛选和键盘操作`);
    await page.close();
  }
} finally {
  await browser.close();
}
