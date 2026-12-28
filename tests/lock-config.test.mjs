/* ════════════════════════════════════════════════════════════════════
   全站免密开关（js/lock-config.js）——离线契约测试
   ────────────────────────────────────────────────────────────────────
   守住五件事：
   1. 配置文件存在、默认上锁，白名单保留自动投递与证明材料；
   2. 核心库的免密分支在 isUnlocked / writeFlag 之前返回，不落解锁痕迹；
   3. 三个入口页都是「先 lock-config、后 crypto-lock」的加载顺序；
   4. 简历页自动投递单独成锁，导出 / 长图在锁外；
   5. 主页「简历」入口单独成锁，头版「简历」按钮随锁收起 / 恢复。
   ════════════════════════════════════════════════════════════════════ */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(resolve(ROOT, p), 'utf8');

test('总开关：配置文件存在且默认上锁，白名单保留自动投递与证明材料', () => {
  const cfg = read('js/lock-config.js');
  assert.match(cfg, /window\.LOCK_CONFIG\s*=\s*\{/);
  assert.match(cfg, /openAll:\s*false/, '默认恢复暗号锁，不再全站公开');
  assert.match(cfg, /keepLocked:\s*\[/);
  assert.match(cfg, /'resume-deliver'/, '自动投递继续上锁');
  assert.match(cfg, /'material:'/, '证明材料按前缀继续上锁');
});

test('核心库：免密分支不写解锁标记，关回开关即可恢复', () => {
  const core = read('js/crypto-lock.js');
  assert.match(core, /function openByConfig/);
  assert.match(core, /setOpenAll:\s*function/);
  const block = core.slice(core.indexOf('function ensureAllLocked'), core.indexOf('function unlockById'));
  assert.ok(block.indexOf('openByConfig(id)') > -1, 'ensureAllLocked 先判免密');
  assert.ok(block.indexOf('openByConfig(id)') < block.indexOf('isUnlocked(id)'), '免密判断在解锁态判断之前');
  assert.ok(block.indexOf('openByConfig(id)') < block.indexOf('inst.apply()'), '免密时不再挂封条');
});

test('页面：三个入口都先加载 lock-config 再加载锁核心库', () => {
  for (const page of ['index.html', 'resume.html', 'projects.html']) {
    const html = read(page);
    const cfg = html.indexOf('js/lock-config.js');
    const core = html.indexOf('js/crypto-lock.js');
    assert.ok(cfg > -1, page + ' 引入 lock-config');
    assert.ok(core > -1, page + ' 引入 crypto-lock');
    assert.ok(cfg < core, page + ' lock-config 必须先于 crypto-lock');
  }
});

test('简历页：自动投递单独成锁，导出与长图不再被锁', () => {
  const html = read('resume.html');
  assert.match(html, /<div class="actions-slot" id="resumeDeliver"/);
  assert.ok(html.indexOf('id="btnDeliver"') > html.indexOf('id="resumeDeliver"'), '投递按钮在锁容器内');
  assert.ok(
    html.indexOf('onclick="openPrintPreview()"') < html.indexOf('id="resumeDeliver"'),
    '导出按钮在锁容器之外',
  );
  const lock = read('js/resume-lock.js');
  assert.match(lock, /id:\s*'resume-deliver'/);
  assert.match(lock, /getElementById\('resumeDeliver'\)/);
});

test('主页：简历入口单独成锁，头版「简历」按钮随锁收起 / 恢复', () => {
  const html = read('index.html');
  assert.match(html, /id="resumeCta"/, '联系方式底部有简历入口容器');
  assert.match(html, /id="heroCta"/, '头版有按钮组容器');

  const adapter = read('js/skills-lock.js');
  /* 主页五把锁：专业技能、最新经历、规划中作品、推荐的人、简历入口 */
  for (const id of ['skills', 'exp-latest', 'upcoming', 'people', 'resume-entry']) {
    assert.match(adapter, new RegExp("id:\\s*'" + id + "'"), '主页存在 ' + id + ' 锁');
  }
  assert.match(adapter, /getElementById\('resumeCta'\)/, '简历入口锁盖在 #resumeCta 上');
  assert.match(adapter, /72d99ab9aa8ac5cd1c37f9dc1bdbf1e5c4d3b79323272ea00fa6aee1ccfe275d/,
    '简历入口局部暗号「给我一份简历」');
  /* 头版那颗按钮塞不下封条，靠统一类名收起 / 恢复 */
  assert.match(adapter, /is-resume-sealed/, '锁定态标记类名');
  assert.match(adapter, /#heroCta a\[href\$="resume\.html"\]\{display:none/, '锁定态收起头版简历按钮');
  assert.match(adapter, /crypto-lock:unlock/, '监听揭封事件恢复按钮');
  assert.match(adapter, /crypto-lock:lock/, '监听回封事件收起按钮');
});

test('主页：叠纸视图下「最新经历」封条跟着当前视图换容器', () => {
  const adapter = read('js/skills-lock.js');
  /* 叠纸视图右侧默认摊开最新那段正文，只封左侧纸堆会漏内容 → 封整块纸堆区 */
  assert.match(adapter, /getElementById\('expDeckWrap'\)/, '叠纸视图封整块纸堆区');
  /* 覆盖层是绝对定位，宿主必须有定位上下文 */
  assert.match(adapter, /\.exp-deck-wrap\{position:relative\}/, '给纸堆区补定位上下文');
  /* 视图切换只改 hidden/class，不产生 childList 变化 → 手动重扫，封条跟着换容器 */
  assert.match(adapter, /CryptoLock\.lock\('exp-latest'\)/, '切换视图后重扫 exp-latest');
  assert.match(adapter, /expViewSwitch/, '监听视图切换按钮');
});
