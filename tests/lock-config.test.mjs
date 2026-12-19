/* ════════════════════════════════════════════════════════════════════
   全站免密开关（js/lock-config.js）——离线契约测试
   ────────────────────────────────────────────────────────────────────
   守住四件事：
   1. 配置文件存在、默认放开，白名单保留自动投递与证明材料；
   2. 核心库的免密分支在 isUnlocked / writeFlag 之前返回，不落解锁痕迹；
   3. 三个入口页都是「先 lock-config、后 crypto-lock」的加载顺序；
   4. 简历页自动投递单独成锁，导出 / 长图在锁外。
   ════════════════════════════════════════════════════════════════════ */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(resolve(ROOT, p), 'utf8');

test('总开关：配置文件存在且默认放开，白名单保留自动投递与证明材料', () => {
  const cfg = read('js/lock-config.js');
  assert.match(cfg, /window\.LOCK_CONFIG\s*=\s*\{/);
  assert.match(cfg, /openAll:\s*true/, '当前处于暂时公开状态');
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
