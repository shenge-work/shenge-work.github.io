import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const ROOT = new URL('../', import.meta.url);
const read = (p) => readFileSync(new URL(p, ROOT), 'utf8');

const PAGES = ['index.html', 'src/pages/index.astro'];

test('两条首页线都有「叠纸 / 平铺」切换入口与两个容器', () => {
  for (const page of PAGES) {
    const src = read(page);
    assert.match(src, /id="expViewSwitch"/, `${page} 应有视图切换控件`);
    assert.match(src, /data-exp-view="stack"/, `${page} 应有叠纸按钮`);
    assert.match(src, /data-exp-view="list"/, `${page} 应有平铺按钮`);
    assert.match(src, /data-exp-view="stack"[\s\S]{0,120}?叠纸/, `${page} 叠纸按钮文案`);
    assert.match(src, /id="expDeck"/, `${page} 应有纸堆容器`);
    assert.match(src, /id="expPanels"/, `${page} 应有读稿纸容器`);
    assert.match(src, /id="expDeckWrap" hidden/, `${page} 叠纸容器默认 hidden（无 JS 时退回平铺）`);
    /* 平铺长卡必须保留：JS 没跑起来时页面不能只剩一个空壳 */
    assert.match(src, /id="expList"/, `${page} 应保留平铺列表容器`);
  }
});

test('纸堆与读稿纸由 main.js 按同一份数据渲染', () => {
  const main = read('js/main.js');
  assert.match(main, /_deck\.innerHTML = _exps\.map/, '纸堆由 experience 数据渲染');
  assert.match(main, /_panels\.innerHTML = _exps\.map/, '读稿纸由同一份数据渲染');
  assert.match(main, /<article class="exp-sheet" data-i=/, '每段经历一张纸');
  assert.match(main, /<article class="exp-panel"/, '每段经历一张读稿纸');
  /* 平铺长卡仍在，且仍调用统一时长函数（与 experience-duration 测试同口径） */
  assert.match(main, /esc\(withDuration\(x\.time\)\)/, '平铺卡仍补时长');
  assert.match(main, /class="exp-card reveal"/, '平铺卡保留原外壳');
});

test('纸边只露公司简称', () => {
  const main = read('js/main.js');
  assert.match(main, /function shortCompany/, '应有简称派生函数');
  /* 卷号自下而上：最旧一段（堆底）= 01，最新一段（顶上）= 最后一号 */
  assert.match(main, /expNo = function \(i\) \{ return _pad\(_exps\.length - i\)/, '卷号自下而上数');
  assert.match(main, /FILE ' \+ expNo\(i\)/, '读稿纸档案号与纸边同号');
  assert.match(main, /\.split\(\/\[·・\|｜\]\/\)\[0\]/, '按「·」取主体');
  assert.match(main, /\.split\(\/\[（\(\]\/\)\[0\]/, '去掉括号里的地域补充');
  assert.match(main, /function shortName/, '展示简称支持数据覆盖');
  assert.match(main, /esc\(shortName\(x\)\)/, '纸边与面板标题用简称渲染');
  assert.match(main, /function sheetRole/, '岗位同样只取第一段');
  assert.match(main, /'<span class="exp-sheet-role">' \+ sheetRole\(x\)/, '纸边用短岗位渲染');
  const data = JSON.parse(read('data/site-data.json'));
  /* 英文品牌在公司名「·」前时（Lessie），靠 shortName 指定中文主体 */
  const zhishu = data.experience.find((x) => x.profileId === 'zhishu');
  assert.equal(zhishu.shortName, '指数引力', '指数引力用 shortName 指定简称');
  /* 公司卡片四行：简称 / 全称 / 产品 / 业务方向·岗位，字段分开存 */
  const first = data.experience[0];
  assert.equal(first.shortName, '速境生活', '每条都显式给简称，不靠全称派生');
  assert.equal(first.company, '深圳速境生活科技有限公司', 'company 只存工商全称');
  assert.match(first.products, /Gym Monster/, '产品名单独一行');
  data.experience.forEach((x) => {
    assert.ok(x.shortName && x.company && x.products, `${x.profileId} 三个字段齐全`);
  });
  /* 简称与全称同一行：全称退成小字跟在简称后面，不再单独占一行 */
  assert.match(main, /'<span class="exp-full">' \+ expName\(x\)/, '全称小字跟在简称后面（可点开公司档案）');
  assert.match(main, /<h3 class="exp-company">' \+ esc\(shortName\(x\)\)/, '标题行先出简称');
  assert.match(main, /<h3 class="exp-panel-co">' \+ esc\(shortName\(x\)\)/, '读稿纸同一套三行结构');
  assert.match(main, /function expProducts/, '产品行单独渲染');
  assert.match(main, /class="exp-products"><span class="exp-k">产品<\/span>/, '产品行带「产品」标签');
  assert.match(main, /<p class="exp-role">' \+ expRoleText\(x\)/, '末行是业务方向 · 岗位');
});

test('交互：悬停 / 点选 / 键盘 / 视图记忆', () => {
  const main = read('js/main.js');
  assert.match(main, /addEventListener\('mouseenter'[\s\S]{0,60}?activate\(idx\)/, '悬停切段');
  assert.match(main, /addEventListener\('focusin'[\s\S]{0,60}?activate\(idx\)/, '键盘聚焦也切段');
  assert.match(main, /ArrowDown|ArrowUp/, '支持上下方向键翻纸');
  assert.match(main, /portfolio_exp_view/, '视图选择落 localStorage');
  /* 默认视图按设备分：PC 叠纸、手机平铺；用户手动切过则优先用记忆值 */
  assert.match(main, /function expDefaultView/, '默认视图按设备判定');
  assert.match(main, /var EXP_NARROW_MQ = '\(max-width: 768px\)'/, '手机断点 768');
  assert.match(main, /return narrow \? 'list' : 'stack'/, '窄屏默认平铺');
  assert.match(main, /function readView\(\) \{\s*return storedView\(\) \|\| expDefaultView\(\);/, '记忆值优先，其次设备默认');
  assert.match(main, /function setView\(view, persist\)/, '视图切换函数');
  assert.match(main, /initExpView\(\);/, '启动时调用');
  /* 权限边界：纸片本身不挂 data-cp（否则点击会被公司档案抽屉抢走） */
  assert.ok(!/class="exp-sheet[^"]*"[^>]*data-cp=/.test(main), '纸片本身不能挂 data-cp');
});

test('样式：错位叠放 + 抽纸 + 面板层叠', () => {
  const css = read('css/style.css');
  assert.match(css, /\.exp-sheet \+ \.exp-sheet \{ margin-top: -30px; \}/, '纸片向上压叠出纸边');
  assert.match(css, /\.exp-sheet \{[\s\S]{0,120}?margin-left: calc\(var\(--i, 0\) \* 16px\)/, '越往下越右错');
  assert.match(css, /\.exp-sheet\.is-on \.exp-sheet-tab \{[\s\S]{0,120}?translate\(-6px, -3px\)/, '当前那张「抽出来」');
  assert.match(css, /\.exp-panel \{[\s\S]{0,80}?position: absolute/, '非当前面板绝对定位叠在同一处');
  assert.match(css, /\.exp-panel\.is-on \{[\s\S]{0,40}?position: relative/, '当前面板回到文档流定高');
  assert.match(css, /@media \(max-width: 820px\)[\s\S]{0,120}?\.exp-deck-wrap \{ grid-template-columns: 1fr/, '窄屏单列');
});
