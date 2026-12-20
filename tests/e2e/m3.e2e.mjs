#!/usr/bin/env node
/**
 * M3-A 主页 SSG 骨架 E2E（docs/react-refactor-plan.md §6-M3 / 分片一验收）
 *
 * 前置：本地双静态服务——旧版仓库根(:8878) 与混排产物 dist(:8879)：
 *   python3 -m http.server 8878 --bind 127.0.0.1
 *   cd dist && python3 -m http.server 8879 --bind 127.0.0.1
 * （REACT_MIGRATED_PAGES 需含 index.html；无 API 环境，留言墙/问答走 mock）
 *
 * 覆盖：板块渲染、SEO 直出、AI 面板全流（3D 舞台点击/问答/依据/JD 卡/预填链）、
 *       项目模态框、分享卡、公司档案抽屉、主题彩蛋、汉堡菜单、留言墙降级态。
 */
import { readFileSync } from 'node:fs';
import { chromium } from 'playwright';

const NEW = process.env.NEW_BASE || 'http://127.0.0.1:8879';
const site = JSON.parse(readFileSync(new URL('../../data/site-data.json', import.meta.url), 'utf8'));
const featuredCount = items => items.filter(item => item.featured !== false).length;
let failed = 0, passed = 0;
const check = (name, cond) => { console.log((cond ? '✓' : '✗') + ' ' + name); cond ? passed++ : failed++; };

const browser = await chromium.launch({ channel: 'chrome', headless: true });
try {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await ctx.newPage();
  await page.goto(NEW + '/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(3000);

  /* ① 板块 SSG 直出 */
  check('title 直出', (await page.title()).includes('陈培胜'));
  const st = await page.evaluate(() => ({
    exp: document.querySelectorAll('.exp-card').length,
    proj: document.querySelectorAll('.works-set')[0].querySelectorAll('.proj-card[data-proj]').length,
    works: document.querySelectorAll('.works-set')[0].querySelectorAll('.work-card').length,
    caps: document.querySelectorAll('.cap').length,
    certs: document.querySelectorAll('.cert-card').length,
    people: document.querySelectorAll('.fp-card').length,
    seo: !!document.querySelector('script[type="application/ld+json"]'),
    navNos: Array.from(document.querySelectorAll('#nav a[data-sec]')).filter(a => !a.hidden).map(e => e.querySelector('.nav-no').textContent),
    navSecs: Array.from(document.querySelectorAll('#nav a[data-sec]')).filter(a => !a.hidden).map(a => a.dataset.sec),
    bodySecs: Array.from(document.querySelectorAll('section[id]')).map(s => s.id)
      .filter(id => ['skills', 'experience', 'education'].includes(id)),
  }));
  check('工作经历完整', st.exp > 0 && st.exp === site.experience.length);
  check('企业项目只展示精选', st.proj > 0 && st.proj === featuredCount(site.projects));
  check('个人作品只展示精选', st.works > 0 && st.works === featuredCount(site.works));
  check('能力矩阵行数', st.caps >= 5);
  check('证书卡', st.certs >= 2);
  // 名单当前仅 1 人（杨胜）；旧版 main.js 快照渲染同样 1 卡 —— 断新旧一致而非固定 >=3
  check('推荐的人（名单现 1 人，新旧一致）', st.people === 1);
  check('JSON-LD 直出', st.seo);
  // 获奖证书、求职意向默认隐藏：其余可见板块为 about…wall 共 7 项 01–07；
  // hero / footerPeople 不占序号（T32）；个人作品已并入项目作品。
  check('导航编号连续不撞号', st.navNos.join('') === '01020304050607');
  check('导航顺序：工作经历后是专业技能，隐藏求职意向',
    st.navSecs.join(',') === 'about,projects,experience,skills,education,contact,wall');
  check('求职意向与状态默认隐藏', await page.evaluate(() =>
    document.getElementById('objective').hidden &&
    document.getElementById('statusPill').hidden &&
    document.querySelector('.idcard-status').hidden &&
    document.querySelector('.hero-meta').hidden));
  check('DOM 板块顺序：experience → skills → education', st.bodySecs.join(',') === 'experience,skills,education');
  check('教育档案链接', await page.evaluate(() => !!document.querySelector('.edu-school-link')));

  for (const [awards, objective] of [[true, false], [true, true], [false, true], [false, false]]) {
    check(`获奖证书=${awards} / 求职意向=${objective}：导航与状态同步`, await page.evaluate(([awards, objective]) => {
      window.setAwardsVisible(awards);
      window.setObjectiveVisible(objective);
      const expected = ['about', 'projects', 'experience', 'skills', 'education',
        ...(awards ? ['awards'] : []), ...(objective ? ['objective'] : []), 'contact', 'wall'];
      const links = [...document.querySelectorAll('#nav a[data-sec]:not([hidden])')];
      return links.length === expected.length && links.every((link, i) => {
        const sec = document.getElementById(link.dataset.sec);
        const no = String(i + 1).padStart(2, '0');
        return link.dataset.sec === expected[i] && !sec.hidden && link.querySelector('.nav-no').textContent === no &&
          sec.querySelector('.section-no').textContent === 'SEC.' + no;
      }) && [...document.querySelectorAll('[data-cs-status]')].every(el => el.hidden === !objective);
    }, [awards, objective]));
  }

  /* ② AI 面板全流（mock /api/chat） */
  await page.route('**/api/chat', async (route) => {
    const body = route.request().postDataJSON();
    if (body && body.mode === 'jd') {
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({
        ok: true,
        match: { overall: { score: 72, verdict: '整体匹配良好', summary: '四覆盖。' },
          rows: [{ req: 'Agent 架构', status: 'covered', evidence: [{ point: 'CP.AI 平台', title: '工作经历｜进门财经｜平台', ratio: 0.6 }] },
                 { req: '5 年金融', status: 'gap', gap: '行业 4 年' }],
          stats: { covered: 1, partial: 0, gap: 1 } },
        meta: { recalled: 6, requirements: 2, merged: 2 } }) });
    }
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({
      ok: true, answer: '我主导过 6 套系统。', sources: [{ id: 's1', title: '工作经历｜进门财经', excerpt: '切片原文ABC' }],
    }) });
  });
  await page.evaluate(() => {
    const mv = document.querySelector('#aiStage model-viewer, #aiStage .ai-mv, #aiStage #aiActor');
    (mv || document.getElementById('aiStage')).dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });
  await page.waitForTimeout(900);
  check('3D 角色点击开面板', await page.evaluate(() => !document.getElementById('aiPanel').hidden));
  check('欢迎语渲染', (await page.evaluate(() => document.querySelector('.ai-msg .ai-bubble')?.textContent || '')).includes('数字分身'));
  check('面板窗口层按钮', await page.evaluate(() => !!document.getElementById('aiWinSize')));

  await page.fill('#aiInput', '你主导过哪些 0→1 系统？');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(900);
  check('问答回答渲染', (await page.evaluate(() => document.querySelector('.ai-msg-bot:last-child .ai-bubble')?.textContent || '')).includes('6 套系统'));
  await page.click('.ai-src');
  await page.waitForTimeout(300);
  check('依据展开切片原文', await page.evaluate(() => !!document.querySelector('.ai-src-body')));

  await page.click('[data-ai-mode="jd"]');
  await page.waitForTimeout(300);
  await page.click('[data-jd-sample="agent"]');
  await page.waitForTimeout(300);
  await page.keyboard.press('Enter');
  await page.waitForTimeout(1200);
  const jd = await page.evaluate(() => ({
    card: !!document.querySelector('.ai-jd-card'),
    score: document.querySelector('.ai-jd-score b')?.textContent || '',
    rows: document.querySelectorAll('.ai-jd-item').length,
  }));
  check('JD 结果卡渲染', jd.card && jd.score === '72' && jd.rows === 2);

  await page.click('[data-jd-open]');
  await page.waitForTimeout(1400);
  check('JD 预填链跳独立页', page.url().includes('jd.html') && (await page.inputValue('#jdText')).includes('Agent'));
  await page.goBack();
  await page.waitForTimeout(2600);

  /* ③ 项目模态框 */
  const track = page.locator('#worksGrid');
  const transform = () => track.evaluate(el => el.style.transform);
  const offscreen = await transform();
  await page.waitForTimeout(250);
  check('作品轨道离屏不更新', offscreen === await transform());
  await track.evaluate(el => el.parentElement.scrollIntoView({ block: 'center', behavior: 'instant' }));
  await page.waitForFunction(x => document.getElementById('worksGrid').style.transform !== x, offscreen);
  // 先悬停在轨道上，暂停后再点卡片，而非等待持续滚动的元素变得稳定。
  await page.locator('#worksScroller').hover();
  await page.locator('.proj-card[data-proj]').first().click();
  await page.waitForSelector('#projModal');
  const modal = await page.evaluate(() => ({ open: !document.getElementById('projModal').hidden, t: (document.getElementById('modalTitle').textContent || '').slice(0, 6) }));
  check('项目模态框打开', modal.open && modal.t.length > 2);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(300);
  check('模态框 Esc 关闭', await page.evaluate(() => !!document.getElementById('projModal').hidden));

  /* ④ 分享卡（canvas 绘制成功才显示按钮） */
  check('分享卡按钮可见', await page.evaluate(() => !document.getElementById('shareBtn').hidden));
  await page.click('#shareBtn');
  await page.waitForTimeout(500);
  check('分享预览弹窗', await page.evaluate(() => !document.getElementById('shareOverlay').hidden));
  await page.keyboard.press('Escape');
  await page.waitForTimeout(200);

  /* ⑤ 公司档案抽屉（data-cp 整卡委托） */
  await page.locator('#experience').scrollIntoViewIfNeeded();
  await page.waitForSelector('.exp-badge.has-logo', { state: 'attached' });
  const ids = site.experience.map(x => x.profileId).filter(Boolean).sort();
  for (const view of ['.exp-card', '#expPanels']) {
    const badges = await page.locator(view + ' .exp-badge[data-cp].has-logo').evaluateAll(els => els.map(el => el.dataset.cp).sort());
    check(view + ' 公司档案徽章桥接', badges.join() === ids.join());
  }
  const drawer = await page.evaluate(async () => {
    document.querySelector('.exp-card[data-cp]').dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await new Promise(r => setTimeout(r, 900));
    const d = document.querySelector('.cp-drawer, .cp-modal, [class*="drawer"]');
    return !!d && (d.textContent || '').includes('深');
  });
  check('公司档案抽屉打开', drawer);
  await page.keyboard.press('Escape');

  /* ⑥ 主题彩蛋：EOF 三连击 → 下一套主题 */
  const egg = await page.evaluate(async () => {
    const eof = document.getElementById('eofEgg');
    for (let i = 0; i < 3; i++) eof.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await new Promise(r => setTimeout(r, 200));
    document.getElementById('themeNextBtn').click();
    await new Promise(r => setTimeout(r, 200));
    return document.documentElement.getAttribute('data-theme');
  });
  check('EOF 彩蛋 + 主题切换', egg === 'blueprint' || egg === 'noir' || egg === 'newsprint');

  /* ⑦ 汉堡菜单（bar-tight） */
  const menu = await page.evaluate(async () => {
    document.body.classList.add('bar-tight');
    document.getElementById('menuBtn').click();
    await new Promise(r => setTimeout(r, 150));
    return document.getElementById('nav').classList.contains('open');
  });
  check('移动菜单展开', menu);

  /* ⑧ 留言墙本地降级态（无 API → 明确提示而非空白） */
  await page.keyboard.press('Escape');
  await page.locator('#wall').scrollIntoViewIfNeeded();
  const wall = await page.locator('#wallList .wall-error').textContent({ timeout: 5000 });
  check('留言墙降级提示', wall.includes('本地静态'));

  console.log(`\nM3-A E2E：通过 ${passed} / 失败 ${failed}`);
  if (failed) process.exitCode = 1;
} finally {
  await browser.close();
}
