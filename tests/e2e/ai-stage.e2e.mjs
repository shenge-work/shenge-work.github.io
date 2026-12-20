#!/usr/bin/env node
/**
 * 数字分身回归。与 m3b.e2e.mjs 共用 dist 静态服务；NEW_BASE 也可指向仓库根目录。
 * 使用真实 model-viewer、GLB 和 WebGL。FRAME_FPS=30 可按素材帧率逐帧复核。
 */
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';

const base = process.env.NEW_BASE || 'http://127.0.0.1:8879';
const fps = Number(process.env.FRAME_FPS || 6);
assert.ok(fps >= 1 && fps <= 60);
const out = '.temp/ai-stage';
await mkdir(out, { recursive: true });
const desktop = { width: 1440, height: 900 };
const mobile = { width: 390, height: 844 };
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] });
const errors = [];

async function openPage(gender, options = {}) {
  const page = await browser.newPage({ viewport: desktop, ...options });
  page.setDefaultTimeout(16000);
  page.on('pageerror', e => errors.push(e.message));
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    // 本地模型仍需 vendor 内配置的 Draco 解码器；禁止其它外部请求。
    if (url.origin === new URL(base).origin || (url.hostname === 'www.gstatic.com' && url.pathname.startsWith('/draco/'))) return route.continue();
    return route.abort();
  });
  await page.goto(`${base}/index.html?assetcdn=0&gender=${gender}`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !window.CP_AI_REACT || window.CP_AI_REACT_READY);
  await page.waitForSelector('#aiStage.is-mv-ready');
  return page;
}

// CSS 只能移动整个画布，单测 DOM 边界抓不到画布内部的断手/切头。
// 暂停后逐个采样 GLB 剪辑，读取实际渲染出的非透明像素，包括未自动启用的女版 Sit。
async function scanFrames(page, gender, size) {
  await page.setViewportSize(size);
  await page.waitForFunction(() => {
    const mv = document.querySelector('#aiStage model-viewer');
    return mv.paused && mv.clientWidth === (innerWidth <= 560 ? 96 : 280);
  });
  const reports = await page.locator('#aiStage model-viewer').evaluate(async (mv, fps) => {
    const frame = () => new Promise(resolve => requestAnimationFrame(resolve));
    await frame(); await frame();
    const stage = mv.closest('#aiStage').getBoundingClientRect();
    const box = mv.getBoundingClientRect();
    if (box.top < stage.top || box.bottom > stage.bottom) throw Error('画布被舞台裁切');
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    const reports = [];
    for (const name of mv.availableAnimations) {
      mv.animationName = name;
      await mv.updateComplete;
      const count = Math.ceil(mv.duration * fps - 1e-4);
      const bounds = [];
      let margin = Infinity;
      for (let i = 0; i < count; i++) {
        mv.currentTime = i / fps;
        await frame(); await frame();
        const img = await createImageBitmap(await mv.toBlob());
        const { width: w, height: h } = img;
        canvas.width = w; canvas.height = h;
        ctx.drawImage(img, 0, 0);
        img.close();
        const pixels = ctx.getImageData(0, 0, w, h).data;
        let top = h, bottom = 0, left = w, right = 0;
        for (let j = 3; j < pixels.length; j += 4) {
          if (pixels[j] < 128) continue;
          const x = (j >> 2) % w, y = Math.floor((j >> 2) / w);
          left = Math.min(left, x); right = Math.max(right, x);
          top = Math.min(top, y); bottom = Math.max(bottom, y);
        }
        const gap = Math.min(left, top, w - 1 - right, h - 1 - bottom);
        if (gap < h * .02 || bottom - top < h * (name === 'Sit' ? .35 : .6)) {
          throw Error(`${name} @ ${i / fps}s: ${w}×${h} 内角色边界 ${[left, top, right, bottom]}`);
        }
        bounds.push({ time: i / fps, left, top, right, bottom });
        margin = Math.min(margin, gap);
      }
      reports.push({ name, count, margin, width: canvas.width, height: canvas.height, bounds });
    }
    return reports;
  }, fps);
  await writeFile(`${out}/${gender}-${size.width}.json`, JSON.stringify(reports));
  console.log(`✓ ${size.width}px`, reports.map(({ name, count, margin }) => ({ name, count, margin })));
  return reports.map(r => r.name).sort();
}

async function checkSequence(gender, greeting) {
  const page = await openPage(gender);
  const stage = page.locator('#aiStage');
  const mv = stage.locator('model-viewer');
  const waitPose = pose => page.waitForSelector(`#aiStage[data-pose="${pose}"]`);
  assert.equal(await mv.evaluate(m => m.animationName), greeting);
  await mv.evaluate(m => {
    window.finishedAt = [];
    m.addEventListener('finished', () => window.finishedAt.push(m.currentTime));
  });
  const duration = await mv.evaluate(m => m.duration);
  assert.ok(await stage.evaluate(s => {
    const r = s.getBoundingClientRect();
    return !s.contains(document.elementFromPoint(r.right - 10, r.bottom - 10));
  }), '舞台透明角落不拦截页面点击');
  await page.waitForFunction(() => document.querySelector('#aiStage model-viewer').currentTime >= 1.25);
  await stage.screenshot({ path: `${out}/${gender}-intro.png` });
  await waitPose('idle');
  assert.deepEqual(await page.evaluate(() => window.finishedAt), [duration], '入场问候必须完整播完');
  if (gender === 'male') {
    const standing = await mv.boundingBox();
    await waitPose('sit');
    assert.deepEqual(await mv.boundingBox(), standing, '坐下只改变骨骼，画布不能瞬移');
    await page.waitForTimeout(700); // 等待 620ms 交叉淡入完成
    await stage.screenshot({ path: `${out}/${gender}-sit.png` });
    assert.equal(await mv.evaluate(m => m.animationName), 'Sit');
  }
  await stage.click();
  await waitPose('greet');
  assert.ok(await stage.evaluate(s => s.inert), '面板已开时角色不再拦截点击和焦点');
  await waitPose('idle');
  assert.deepEqual(await page.evaluate(() => window.finishedAt), [duration, duration], '点击问候也只完整播放一次');
  await page.click('#aiClose');
  await stage.click();
  await waitPose('greet');
  const chat = page.waitForRequest('**/api/chat');
  const { promise, resolve } = Promise.withResolvers();
  await page.route('**/api/chat', async route => {
    await promise;
    await route.fulfill({ json: { ok: true, answer: '收到测试问题。', sources: [] } });
  });
  await page.fill('#aiInput', '介绍一下自己');
  await page.press('#aiInput', 'Enter');
  await chat;
  await waitPose('thinking');
  assert.equal(await mv.evaluate(m => m.animationName), gender === 'male' ? 'Idle' : 'Think');
  await page.click('#aiWinSize');
  await page.waitForFunction(() => getComputedStyle(document.querySelector('#aiStage')).opacity === '0');
  assert.ok(await mv.evaluate(m => m.paused), '最大化后停止绘制');
  await page.click('#aiWinSize');
  await page.waitForFunction(() => getComputedStyle(document.querySelector('#aiStage')).opacity === '1');
  assert.ok(await mv.evaluate(m => !m.paused), '还原后恢复播放');
  await page.evaluate(() => document.body.classList.add('cpai-speaking'));
  await page.waitForFunction(() => Number(getComputedStyle(document.querySelector('.ai-stage-talk')).opacity) > .9
    && getComputedStyle(document.querySelector('.ai-stage-think')).opacity === '0');
  await page.evaluate(() => document.body.classList.remove('cpai-speaking'));
  resolve();
  await waitPose('idle');
  await page.click('#aiClose');
  await stage.press('Enter');
  await waitPose('greet');
  await page.keyboard.press('Escape');
  await waitPose('idle');
  assert.equal(await mv.evaluate(m => m.animationName), 'Idle');
  console.log(`✓ ${gender} 问候播完、待机、点击、提问打断、最大化/还原、回答和键盘重开`);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.waitForFunction(() => document.querySelector('#aiStage model-viewer').paused);
  const expected = gender === 'male' ? ['Idle', 'Sit', 'Wave'] : ['Greeting', 'Idle', 'Sit', 'Think'];
  for (const size of [desktop, mobile]) assert.deepEqual(await scanFrames(page, gender, size), expected);
  await mv.evaluate(async m => { m.animationName = 'Idle'; await m.updateComplete; m.currentTime = 0; });
  await stage.screenshot({ path: `${out}/${gender}-mobile.png` });
  for (const [width, height, stageWidth] of [[561, 800, 280], [560, 800, 96], [844, 390, 96], [1440, 900, 280]]) {
    await page.setViewportSize({ width, height });
    await page.waitForFunction(w => document.querySelector('#aiStage model-viewer').clientWidth === w, stageWidth);
    assert.equal(await mv.evaluate(m => m.getCameraOrbit().radius), 300);
  }
  await page.close();
}

async function checkMobile() {
  const page = await openPage('male', { viewport: mobile, hasTouch: true, deviceScaleFactor: 2, reducedMotion: 'reduce' });
  const stage = page.locator('#aiStage');
  assert.equal(await stage.locator('model-viewer').evaluate(m => m.paused && m.animationName === 'Idle'), true);
  await stage.tap();
  await page.waitForSelector('#aiPanel');
  assert.equal(await stage.evaluate(s => getComputedStyle(s).opacity), '0');
  await page.tap('#aiClose');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.waitForFunction(() => !document.querySelector('#aiStage model-viewer').paused);
  await stage.tap();
  await page.waitForFunction(() => document.querySelector('#aiStage model-viewer').paused);
  await page.tap('#aiClose');
  await page.waitForFunction(() => !document.querySelector('#aiStage model-viewer').paused);
  await page.evaluate(() => { window.setGender('female'); window.setGender('male'); window.setGender('female'); });
  await page.waitForSelector('#aiStage.is-mv-ready[data-skin="female3d"]');
  assert.equal(await stage.locator('model-viewer').count(), 1);
  await page.route('**/*.glb*', route => route.abort());
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForSelector('#aiStage [data-fallback] svg');
  await stage.tap();
  await page.waitForSelector('#aiPanel');
  console.log('✓ 触屏、减少动态、快速换肤和模型请求失败后的入口');
  await page.close();
}

try {
  await checkSequence('male', 'Wave');
  await checkSequence('female', 'Greeting');
  await checkMobile();
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
