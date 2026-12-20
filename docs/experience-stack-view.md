# 主页「工作经历」叠纸视图 · 交互与实现规范（SEC.03 / EXP DECK）

> 适用代码：`index.html` / `src/pages/index.astro`（两行线同结构）、`js/main.js`（`renderExperience` 内的纸堆与面板、
> `initExpView()`、`shortCompany()`、`plainPeriod()`）、`css/style.css`（「SEC.03 工作经历 · 视图切换」段落）、
> `js/skills-lock.js`（exp-latest 封条挂点）、`tests/experience-stack-view.test.mjs`
> 目标读者：后续改这个板块的人。本文只讲**为什么这样排、怎么改不塌、怎么验收**。

---

## 0. 一句话

工作经历同一份数据出两种看法：**叠纸错位（默认）** 把 5 段经历压成一叠纸，只露公司简称与起止，
最新在最上、最旧压最底下，鼠标悬停 / 键盘聚焦就把那张「抽出来」，右侧读稿纸摊开全文；
标题右侧一个开关随时切回原来的**垂直平铺**长卡，选择记在 `localStorage`。

---

## 1. 为什么是「叠纸」而不是再做一个卡片墙

板块本身只有 5 段经历。平铺长卡信息密度高、但纵向很长，首屏之后的阅读要一直往下拖；
人才档案终端（Hero 的 `.idcard`）已经建立了「纸 / 档案 / 抽出」的语言，工作经历用同一套语言，
访客不用学第二套隐喻。所以新增的是**档案感更强的收纳形态**，不是另一种卡片皮肤。

三条硬约束来自需求本身：

| 需求 | 落地 |
|---|---|
| 最新的在最上面，最早的压在最底下 | 数据顺序即由新到旧（`data/site-data.json` → `experience` 数组），渲染不排序、不改写 |
| 只露公司简称，不露全称 | `shortCompany()` 从 `company` 全称派生；纸边只放简称，全称降级成面板里的一行小字 |
| 悬停哪张就显示哪段 | `mouseenter` / `focusin` → `activate(i)`，一次只摊开一张 |

---

## 2. 结构

```html
<section class="section" id="experience">
  <div class="section-head">
    …
    <div class="exp-view-switch" id="expViewSwitch" role="group" aria-label="工作经历视图">
      <button class="exv-btn is-on" data-exp-view="stack" aria-pressed="true">▤ 叠纸</button>
      <button class="exv-btn"       data-exp-view="list"  aria-pressed="false">☰ 平铺</button>
    </div>
  </div>

  <div class="exp-deck-wrap" id="expDeckWrap" hidden>   <!-- 无 JS 时保持 hidden -->
    <div class="exp-deck-col">
      <div class="exp-deck" id="expDeck"></div>          <!-- 纸堆，JS 渲染 -->
      <p class="exp-deck-foot" id="expDeckFoot"></p>      <!-- 共 5 卷 · 2021.09 → 至今 -->
    </div>
    <div class="exp-panels" id="expPanels"></div>        <!-- 读稿纸，JS 渲染 -->
    <p class="exp-deck-hint">…操作提示…</p>
  </div>

  <div class="exp-list" id="expList"><!-- 平铺长卡，原样保留 --></div>
</section>
```

**两个容器都直接写在 HTML 里、内容由 JS 灌。** 理由：`js/company-profile.js` 只在启动时给
`.exp-badge` / `.cp-quick` 各填一次 logo 与「规模 / 行业 / 融资」速览行；节点必须在它跑之前就存在，
所以纸堆与面板在 `renderSite()` 里一次性全量渲染（不做懒加载、不按需建 DOM）。

---

## 3. 几何：纸边是怎么算出来的

纸堆不是随便负 margin 叠出来的，四个数字互相咬合，改一个要连带改另外几个：

| 量 | 桌面 >820px | 420–820px（单列） | <420px（单列） | 作用 |
|---|---|---|---|---|
| `--i` 右错 | `margin-left: calc(var(--i) * 16px)` | `* 16px` | `* 10px` | 越旧越往右，形成扇形错位 |
| 压叠 | `.exp-sheet + .exp-sheet { margin-top: -30px }` | `-26px` | `-24px` | 上一张的下沿被下一张盖住 |
| 卡片高 `.exp-sheet-tab` | `92px` | `86px` | `78px` | 露出的纸边 = 高 − 压叠 = 62 / 60 / 54px |
| 下内边距 | `padding-bottom: 30px` | `26px` | `24px` | **等于压叠量**，文字才落在露出的那条纸边正中间 |
| 纸堆宽度 | `minmax(280px,400px)` 列宽 | `max-width: 560px` | 撑满 | 单列时若不限宽，纸堆会摊成一根很宽的横条，叠纸感消失 |

推论：`tab 高 − 压叠 = 可读纸边高`。想让纸边更高就把 `tab` 高调大（同时不改压叠）；
想让叠得更紧就加压叠，但 `padding-bottom` 必须跟着加，否则文字被下一张切掉一半。

底下还垫了一张蓝色底板 `.exp-deck::before`（`top:38px; left:74px`），让最旧那张下面也有「更早的卷」的厚度，
不至于视觉上断在一张白纸上；单列档位同步改小（`32/46`、`34/70`）。底板的右/下永远贴着纸堆内容盒，
所以纸片右缘始终对齐，只有左缘一层层错开。

---

## 4. 纸边上放什么

一行两段 + 一个时间胶囊：

```
[8px 索引色条] 01  速境生活              [2026.12—至今]
                    AI Agent 工程师（AI 私教）
```

- **NO.**：卷号**自下而上**数——压在堆底的最旧一段是 `01`，最上面最新的一段是最后一号（现为 `05`），
  等于「把一叠纸从下往上翻，正好是时间正序」。等宽字体，`aria-hidden`（读屏不需要念编号）。
  实现上 `data-i` 仍是数据顺序（`0` = 最新，样式与交互都按它走），只有显示编号取 `_exps.length - i`。
- **读稿纸编号**：右上角 `FILE 05 / 05` 与纸边同号，切到平铺视图时编号消失（长卡不编号）。
- **简称** `.exp-sheet-co`：21px/900，`nowrap + ellipsis`。四个字以内最稳。
- **岗位** `.exp-sheet-role`：12.5px 次要色，同样省略号；内容由 `sheetRole()` 只取 ` · ` 前的第一段
  （「Java 工程师 · 获评「高级程序员」职称」→「Java 工程师」），完整称号留给读稿纸；
  <420px 的手机档**直接隐藏**（窄屏塞不下，公司简称 + 起止已经够定位）。
- **时间** `.exp-sheet-time`：只放 `plainPeriod(x.time)`，**必须去掉 `withDuration()` 补的「（6个月）」**，
  否则长串在窄纸上顶出去。平铺卡仍用带时长的版本，两边口径分开。
- 左缘 8px 色条：非选中 `--ink`，选中 `--orange`——这是「当前这张」的第二个信号（第一个是抬升）。

**简称的派生规则**（`shortCompany(name)`，默认不额外配字段）：

```
「速境生活 · 深圳速境生活科技有限公司」→ 速境生活        （先按 · 切主体）
「周生生（中国）商业有限公司」        → 周生生          （再按 （ 切掉地域补充）
「…科技有限公司」                     → 去掉 科技/网络/信息/商业/技术/文化/传媒/集团/电子/实业/控股
```
派生失败（全被切空）时回退全称。

**例外用 `shortName` 显式指定**：英文品牌名（`Lessie`、`hicreator.ai`）派生不出中文简称，
就在该条数据上写 `shortName: "指数引力"`。读取走 `shortName(x)`：有 `shortName` 用它，没有才走派生。
现为：速境生活 / 进门财经 / 指数引力 / 房极客 / 周生生。

**公司卡片三行结构**（纸边、读稿纸、平铺卡共用同一套数据，改数据只改一处）：

| 行 | 字段 | 例（指数引力） |
| --- | --- | --- |
| ① 公司简称 + 全称 | `shortName`（缺省由 `company` 派生）+ `company` | 指数引力 `深圳指数引力科技有限公司` |
| ② 产品名 | `products`（字符串或数组，join ` / `） | lessie.cn / hicreator.ai |
| ③ 业务方向 + 岗位 | `companyNote · role` | 网红营销 SaaS · Agent 工程师（AI 营销）· 创始团队成员 |

① 行里全称退成等宽小字（`.exp-full`，`display:inline`），跟在简称后同一行，不再单占一行；
全称仍是公司档案深链，窄屏允许折行。`company` 只放工商全称，不拼前缀；外界认得的品牌与产品
拆到 `shortName` / `products`。② 行前的小标签「产品」由 `.exp-k` 渲染，无 `products` 时整行不出现。

**默认视图按设备分**：PC（`min-width: 769px`）默认叠纸，手机默认平铺——双列纸堆 + 读稿纸在
窄屏要来回滚，平铺长卡一屏一条更好读。判定在 `expDefaultView()`（`matchMedia('(max-width: 768px)')`），
`readView()` 先用 `localStorage` 里的手动选择，没有才回落到设备默认；用户没手动切过时，
视口跨断点（转屏 / 拉窗口）会跟着换默认视图。开关本身两端都在，手机上也能切回叠纸。

---

## 5. 读稿纸：为什么所有面板叠在同一处

```css
.exp-panels { position: relative; }
.exp-panel  { position: absolute; top/left/right: 0; opacity: 0; visibility: hidden; transform: translateY(10px); }
.exp-panel.is-on { position: relative; opacity: 1; visibility: visible; transform: none; }
```

只有 `.is-on` 那张回到文档流，所以 `.exp-panels` 的高度**永远等于正在摊开那张纸的高度**，
其余几张贴在同一位置做 `.26s` 交叉淡入。面板内部 `flex column` + `min-height:320px`，
`.exp-panel-foot { margin-top: auto }` 把标签行与「打开公司档案 ↗」压到纸底，短经历也不会塌成一坨。

面板头部顺序：logo 小方块（46px，随文排版，不再贴卡角）→ 简称（大标题）/ 全称（小字，带 `data-cp` 档案链接）/
业务标签 + 岗位 → 右侧时间胶囊；右上角 `FILE 05 / 05` 是档案编号（与纸边卷号一致，同为先 01 后 05 的自下而上编号）。

### 已知取舍

**面板高度随选中条目变化**（当前实现）。叠纸区右侧会随悬停的条目上下浮动，从而带动板块下方内容位移。
选择「高度真实」而不是「固定高度 + 内部滚动」，是因为工作经历条目长短差异大（速境 1 条 vs 进门财经 4 条），
固定高会让短条目留一大片空白、长条目出现内部滚动条。如果后续觉得视线跳动更难受，
改成固定 `height` + `.exp-panel` 内部 `overflow:auto` 即可，只动这一处。

---

## 6. 交互与可访问性

| 动作 | 结果 | 代码 |
|---|---|---|
| 悬停某张纸 | 抽出来 + 右侧展开该段 | `sheet.mouseenter → activate(i)` |
| Tab 聚焦 / 点选 | 同上（键盘路径与鼠标等价） | `sheet.focusin`、`tab.click` |
| ↑ ↓ ← → | 在纸间移动焦点（焦点过去即展开） | `tab.keydown` + `focusSheet()` |
| Home / End | 跳到最新 / 最早 | 同上 |
| 点「平铺 / 叠纸」 | 切换视图并记住 | `setView(view, true)` → `localStorage` |

- 只抬当前那张：`.exp-sheet.is-on .exp-sheet-tab { transform: translate(-6px,-3px); box-shadow: var(--shadow-lg) }`；
  非选中悬停只轻抬 `-3px,-1px`，避免「悬停的和选中的一样高」分不清。悬停规则包在
  `@media (hover: hover)` 里，触屏不会卡在 hover 态。
- 语义：`button[aria-expanded][aria-controls="expPanel n"]` + `article[aria-labelledby][aria-hidden]`，
  `activate()` 同时写这三个属性；纸片本身**不挂 `data-cp`**，否则点击会被公司档案抽屉抢走。
- 触屏点选后若面板不在视口内（`top > innerHeight-120` 或 `bottom < 120`），`scrollIntoView({block:'center'})`
  把读稿纸拉到眼前——手机上不用自己往下找。
- 动效走全局 `prefers-reduced-motion` 规则（`transition-duration: .01ms !important`），无需单独处理。

---

## 7. 退化与联动

- **无 JS**：`#expDeckWrap` 静态带 `hidden`，`#expList` 不隐藏 → 页面照旧是一列平铺长卡，不会露出空壳。
  （这也是新测试里断言 `hidden` 的原因：以后谁把 `hidden` 删了，无 JS 用户会看到两个空 div。）
- **`js/skills-lock.js`**：「最新一段经历」封条原本挂在第一张平铺卡的角上。切到叠纸视图后平铺卡
  `offsetParent === null`，`findBox()` 改挂 `#expDeck`（`.clk` 是 `inset:0` 覆盖层，`.exp-deck` 自带
  `position:relative`）。锁不会因为换视图而消失或错位。
- **`js/company-lazy.js`**（按 `#experience` 做视口隔离）、guide-tour（只认 section id）不受影响。
- **两行线同步**：`index.html` 与 `src/pages/index.astro` 的这段结构、版本号参数必须一起改；
  `.astro` 只是同一份 DOM 的 SSG 复刻，`js/main.js` 在两种产物上都跑，所以**逻辑只写一遍**。

---

## 8. 验收清单

```bash
node --test tests/experience-stack-view.test.mjs      # 5 项契约
node --test tests/*.test.mjs                          # 全量回归
python3 -m http.server 8791 --bind 127.0.0.1          # 本地预览 http://127.0.0.1:8791/index.html
```

人工过一遍（桌面 + 390×844 各一次）：默认进来是叠纸且第一张已展开 → 悬停第 4 张右侧换成第 4 段 →
Tab 进纸堆后按 ↓ 焦点与面板同步下移 → 点「平铺」变 5 张长卡、纸堆隐藏 → 刷新仍是平铺 →
点「叠纸」回来 → 面板里「打开公司档案 ↗」能开抽屉 → 无横向滚动条。
