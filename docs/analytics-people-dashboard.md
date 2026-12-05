# 页脚「推荐的人」流量转化：埋点口径 + 统计看板配置

> 目标：回答「推荐位到底有没有导流」——有多少人真的看到了这几张卡、其中多少人点出去、
> 哪一位被点得最多、点击的人从哪来。
>
> 代码侧已完成（`js/analytics.js` 的 `people_impression` / `people_click`），
> 本文是**统计平台上的配置步骤**。平台能力按 2026-12 的 Umami v3 与 Clarity 官方文档核对过，
> 界面文案可能随版本微调，按钮名（Add goal / Add funnel / New board）是稳定的。

---

## 一、先记住三个口径（最容易误读的地方）

| 指标 | 算法 | 为什么这么算 |
|---|---|---|
| **推荐位 CTR** | `people_click` ÷ `people_impression` | 分子分母都来自推荐位本身，衡量「卡片文案 + 理由」的说服力 |
| **全站 → 推荐位点击率** | Umami Goal 的 Conversion rate | 分母是**全站访客**（含没滚到页脚的人），衡量这块对全站流量的贡献，天然很低，不要拿它跟 hero CTA 比 |
| **会话级转化** | Funnel 第 2 步 ÷ 第 1 步 | 同一访客在同一窗口内「先看到、后点击」的比例，能看到流失 |

> `people_click` 也会照常计入 `outbound`（站外链接总量）。这是故意的：
> 外链总量这条老曲线从 2025 年起就有数据，不能因为新增细分事件而断档。
> 所以**不要**把 `outbound` 与 `people_click` 相加，后者是前者的子集。

---

## 二、埋点已经做了什么

### 事件表

| 事件名 | 触发时机 | 事件属性 |
|---|---|---|
| `people_impression` | 某张卡片有 50% 进入视口并**停留满 1 秒** | `person` `rank` `host` `total` |
| `people_click` | 点击卡片跳往对方站点 | `person` `rank` `host` `total` |

属性含义：

- `person`：推荐人姓名，**按人聚合的主键**（也是报表里唯一该拿来分组的值）
- `rank`：在第几顺位（1 起），用来验证「排前面的更常被点」这个假设
- `host`：目标站点域名（已剥掉 `www.`），防止以后改链接时归因断裂
- `total`：点击/曝光当时的卡片总数，名单从 1 人扩到 4 人时，CTR 才有可比性

### 去重与计数规则（决定了分母可信不可信）

- **每张卡片、每个访客、每次页面加载最多记 1 次曝光**。划过不算，必须停 1 秒。
- 卡片是「先渲染快照、再用云端 `/data/people.json` 覆盖」的，会重绘。
  重绘不会重复加分母（`impressionFired` 按 `person` 记名）。
- 同一访客点两张不同卡片会记 2 次 `people_click`（同一人多卡点击是真实行为）。
- 刷新页面重新计数；`localhost` / `127.0.0.1` / `file://` 直接跳过，不污染线上数据。
- 没有 `IntersectionObserver` 的老浏览器退化成「进页面即记曝光」，分母会偏大，
  表现为 CTR 偏低——遇到异常低值先看这段。

### 数据在哪看

- Umami：**Events** 页 → 事件名筛 `people_impression` / `people_click`；
  **Properties** 标签 → 按 `person` 拆；**Filters → Event properties** → 锁定某个人。
- Clarity：`people_click` 作为自定义事件出现在会话详情的事件列表；
  另外点击时写了会话级 tag `people_clicked = 姓名`，用于筛录屏（见第四节）。

---

## 三、Umami 看板配置

前提：站点已配置 Website ID（`js/analytics.js` 里已有 `5c0668b9-…`），
先在线上真实点一次卡片，确认 **Events** 页出现 `people_click`，再往下配。

> **3.1 / 3.2 已经建好了**（2026-12-05 在 cloud.umami.is 上代建，名字与参数如下）。
> 下面保留步骤说明，是为了以后改口径（例如换窗口时长）时照着改，不用重新猜。

### 3.1 Goal：推荐位点击

1. 进入站点 → **Goals** → **Add goal**
2. Name：`推荐位点击`
3. Action：**Triggered event** → 填 `people_click`
4. Save

看什么：Conversion rate（全站访客里点过推荐位的比例）、Completions、Median time to convert。
Breakdown 可按国家/设备/浏览器拆——**这个 breakdown 比总数有用**，
能看出是不是只有桌面端用户在点（页脚在移动端要滚很久）。

> Goal 只能按「事件名」或「页面 URL」设条件，不能带属性条件。
> 所以「只看杨胜那张卡」要用 Events 页的属性筛选，不要试图建 4 个 goal。

### 3.2 Funnel：看到 → 点

1. **Funnels** → **Add funnel**
2. Window：`30` 分钟（够一次浏览里从页脚滑回来再点；设太短会漏，设太长会把回访算进来）
3. Step 1：Triggered event → `people_impression`
4. Step 2：Triggered event → `people_click`
5. **不要**勾 Strict order —— 默认口径允许中间看点别的（真实行为就是先看到、逛一圈、再回来点），
   Strict order 会把这类人判成流失，把转化率压低
6. Name：`推荐位 曝光到点击`

看什么：第 2 步的转化率、两步之间的流失人数、Median time to convert。
「Median time to convert」是这块最有意思的数：几秒内就点 = 理由写到了点上；
几分钟 = 用户在拿它和自己的需求比对。

### 3.3 Board：已代建两个看板（2026-12-05）

**已经建好的（账号 shenge.work@gmail.com，站点 chenpeisheng.cn）**：

| 对象 | 名字 | 配置 |
|---|---|---|
| Goal | `推荐位点击` | 触发事件 `people_click` |
| Funnel | `推荐位 曝光到点击` | 窗口 30 分钟；步骤 1 = `people_impression`，步骤 2 = `people_click`；**未勾 Strict order** |
| Board | `推荐的人 · 流量基线` | 一个 **Metrics bar**（Traffic 分类），提供分母参照 |
| Board | `推荐的人 · 点击转化` | **三行**：第 1 行 **Goal**（选 Goal `推荐位点击`）+ 第 2 行 **Funnel**（选漏斗 `推荐位 曝光到点击`）+ 第 3 行 **Events chart** |

`推荐的人 · 点击转化` 打开就是你最想要的那张板：上面是 `people_click` 转化率进度条
（建好当天实测 `1 / 10`、`10%`，来自埋点上线后的一次真实点击），
中间是漏斗两步（步骤 1 `people_impression`、步骤 2 `people_click`，实测各 100% / 1 访客），
最下面是**事件趋势图**（标题「事件趋势：曝光 vs 点击」），用来判断曝光与点击是否同形。

**设计器里可用的组件清单**（Design → 点格子中间的 `+` → Components 列，实测）：

- **Traffic**：Metrics bar / Visitors chart / Metrics table / World map / Weekly traffic
- **Events**：Event metrics bar / Events chart / Event properties
- **Behavior**：**Goal**（某个已保存目标的转化进度）/ **Funnel**（某个已保存漏斗的步骤转化）
- **Realtime**：Realtime metrics bar

**第 3 行已经加好的组件**（2026-12-05 代建完成）：

| 组件 | 分类 | 标题 | 实测表现 |
|---|---|---|---|
| Events chart | Events | `事件趋势：曝光 vs 点击` | 24h 内柱状图有数，图例含 `people_click` / `people_impression` |

> **Events chart 没有事件筛选配置**：它的属性只有「网站 / 标题 / 描述」三项，
> 图表默认画出该网站**全部**自定义事件（实测图例里有 `nav_jump`、`scroll_depth`、
> `guide_shown`、`guide_hide`、`theme_switch`、`people_click`、`outbound`、`people_impression`）。
> 要看「曝光和点击是否同形」，直接点图例把无关事件点灰即可 —— 这是**当前视图的临时筛选**，
> 不会写回看板，也不会影响第 1 行的 Goal 和第 2 行的 Funnel。
> 不要用看板顶部的「筛选器」按 event 过滤：那是**全局**筛选，会把 Goal / Funnel / 流量基线一起改口径。

> **设计器实操（重要，2026-12-05 实测）**：格子中间的 `+`、右侧行工具栏的 `+`/`−`、
> 底部的 `Add row` 都是**悬浮态才出现**的按钮。用自动化点击时，`移动 → 点击` 连发会只落焦点
> 不触发（表现为出现绿色焦点环但面板不弹）。可靠的顺序是
> **移动到位 → 停一下（截图/等待 ≥1s）→ 再单击**；单次点击就够，连点两次反而会把刚开的弹窗关掉。
> `Add row` 在**新建的空看板**上总是能点开；已有内容的看板上如果点了没反应，先 `Esc`/刷新再试。

> **两级保存，缺一层就会白干**：
> ① 组件属性面板右下角的 `保存` 只写进**当前设计态**（此时看板上能看到新块，但刷新就没了）；
> ② 必须再点页面**右上角**的 `保存` 才提交到后台。
> **落库成功的判定信号**：点完右上角保存后，页面会从设计态切回阅读态 ——
> 右上角三个按钮变成 `设计 / 编辑 / Clone`，每张卡片右上角出现站点标签（`chenpeisheng.cn`）。
> 如果点完仍停在 `取消 / 保存`，就是没生效，重来。
> 另：在**滚动到底部**的状态下点保存容易点空（`Home` 会过冲，按钮位置随滚动变化），
> 稳妥做法是先滚到顶、**重读一次按钮坐标**再点。

> 为什么要有流量基线：CTR 环比掉一半时，要先排除「这周整体没人来」，
> 否则会把流量波动误判成文案失效。

### 3.4 按人拆分：谁被点得最多

**Events** → 事件选 `people_click` → **Properties** 标签 → `person` 一栏会列出每个人名与次数。
名单变长后，这一栏就是「换人」的唯一依据：连续 4 周曝光正常但点击为 0 的人，应该换掉。

也可以用 **Filters → Event properties** 锁定 `person = 杨胜`，再回看 Events chart，
对比他单独的趋势（例如你在别处推了他一次之后，本站点击是否跟着涨）。

### 3.5 Segments：把「点过推荐位的人」存下来

**已在后台建好**（2026-12-05）：细分（页面里叫「受众 → 细分」）名 `点过推荐位的人`，
唯一条件 `事件 = people_click`，匹配方式 `全部`。

之后任何报表都能叠加这个细分，回答「这类人的来源渠道是不是和普通访客不同」
（例如更多来自 GitHub、更少来自搜索引擎）。如果推荐位真的在导流，
这些人的 referrer 结构应该和全站有可见差异。

> **当前读数异常，先按下面口径用**：细分定义本身核对无误（重开编辑面板确认过
> `事件 = people_click`），但叠加到概览/事件页时 24 小时内全是 0，
> 而同期「事件」页里 `people_click` 是有数的。同一天用 `路径 = /` 建的对照细分
> 能正常出浏览量，说明细分功能没坏，是「按事件筛细分」这条链路在当前数据量下没匹配上。
> 结论：**别依赖这个细分做判断**，看曝光→点击请直接用 3.1 的 Goal、3.2 的 Funnel，
> 以及「事件」页里按 `people_click` 看明细；等真实点击累积几天再回来看它是否开始出数。

**新建细分的实操要点（这个表单不直观，重要）**：

- 左栏是「字段目录」，**点一下就往右栏加一条条件**；选错字段点右栏那条末尾的 `×` 删掉。
  （容易踩的坑：左栏被截断时用方向键向下翻，方向键**每按一次也会加一条条件**，
  最后会出现「市/县」「设备」一堆空条件，必须逐条删。）
- 左栏列表比弹窗高，看不到 `其他 → 事件` 时，先把焦点点到左栏再按 `End`：它会滚到底
  并把 `事件` 高亮出来，此时再点。
- 值是**多选**：点开值下拉后有搜索框，输入 `people_click` 过滤再选；
  误点别的值会变成「/, /#company=zhishu」这种多值，再点一次取消即可。
- 保存按钮在弹窗底部，弹窗比较高时会被切掉：从「名字」输入框起按 6 次 `Tab` 到
  `保存`，或先 `Tab` 把焦点带到页脚再点。
- 保存是否成功，看列表里这条记录的「已创建」时间刷新即可；重开铅笔图标可复核条件。

---

## 四、Clarity 配置（看画面，不看数字）

Umami 告诉你「点了 7 次」，Clarity 告诉你「他是先读了理由还是直接点名字」。

### 4.1 自定义 tag：按人筛录屏

代码已在点击时执行 `clarity('set', 'people_clicked', 姓名)`。

1. **Recordings** → **Filters** → **Custom tags** → 选 `people_clicked` → 选值（如 `杨胜`）→ Apply
2. tag 生效有延迟（官方口径 30 分钟–2 小时），当天配完不要立刻断言「没数据」
3. 保存成 **Segment** 方便下次一键复用

在录屏里重点看两件事：点击前有没有 hover（`title` 里是完整推荐理由，只有 hover 才看得到全文）、
以及是不是在移动端误触。

### 4.2 Click map：页脚这块到底有没有被点

**Heatmaps** → 选 `/`（首页）→ **Click map** → 滚到页脚。
如果推荐位区域几乎空白，说明问题在「曝光」而不是「文案」——
去 Umami 看 `people_impression` 与 `scroll_depth: 100%` 的比例是否对得上。

> Clarity 的 **Funnels** 只支持页面浏览与 smart events（自动识别的事件），
> 不支持我们自定义的 JS 事件名。所以「看到→点击」的漏斗请只在 Umami 建，
> 不要在 Clarity 里重复配一遍。

---

## 五、怎么读这些数（结论优先）

| 现象 | 大概率原因 | 动作 |
|---|---|---|
| `people_impression` 很少，和 `scroll_depth 100%` 差不多 | 页脚本来就少人到底，不是推荐位的问题 | 想提升这块的绝对量，得先让内容把人留到页脚，改卡片没用 |
| 曝光正常、点击 0–1 | 卡片没说服力：理由太抽象，或人名对访客没有认知度 | 换理由（前 14 字要带出最强看点），或换成对方更知名的作品链接 |
| 曝光正常、CTR 5%+ | 这块在有效导流 | 别动；可以考虑把名单从 1 人扩到 2–3 人（注意 `meta.footerCount` 上限 4） |
| 只有移动端不点 | 页脚在手机上是「滚到底才看到」的位置 | 接受它，或把推荐位提到更靠前的位置（属于版式改动，另议） |
| `people_click` 比 `people_impression` 还多 | 同一访客点了多张卡（正常），或老浏览器退化了曝光分母 | 先看 Events 页的 unique 值，再看设备分布 |

**别误读的两点**：

1. Goal 的 Conversion rate 分母是**全站访客**。一个人均浏览 3 页、页脚曝光率 20% 的站，
   这块的 goal 转化率天然在 1% 以下，这是正常值，不是故障。
2. `outbound` 里包含推荐位点击。看「外链结构变化」时，要么先减掉 `people_click`，
   要么直接用 `host` 拆（`resume.nodetime.top` 就是杨胜那条）。

---

## 六、免费额度：加埋点前先算一笔

Umami 免费额度是 **10 万事件/月**，页面浏览也算事件。

一块 4 张卡的推荐位，每个滚到页脚的访客最多产生 **4 个 `people_impression`**。
假设月 PV 2 万、其中 30% 滚到页脚：

```
2 万 PV + 2 万 × 30% × 4 张 ≈ 2 万 + 2.4 万 = 4.4 万事件/月
```

远低于额度，安全。真正会吃额度的是名单扩到十几人（`meta.limit` 是 24，但页脚只取 `footerCount`）。

**额度吃紧时的降级方案**（只在接近 10 万时再动）：把曝光从「每卡一次」改成「整节一次」——
在 `js/analytics.js` 的 `initPeopleTracking` 里把 `fire(card)` 改成观察 `#footerPeople`
并按节上报 `people_impression`，CTR 口径随之变成「看到整节的人里点了的比例」，
分母缩小、数值变大，历史数据不可直接对比，改之前先记一笔口径切换日期。

---

## 七、验收清单

上线后按顺序过一遍，任一步不对就停下查：

- [ ] `curl` 或浏览器确认线上 `js/analytics.js?v=20261205a`（版本串变了才会真正生效）
- [ ] Umami **Realtime** 里打开首页，滚到页脚停 2 秒 → Events 出现 `people_impression`
- [ ] 点一次卡片（会跳到对方站点）→ Umami 出现 `people_click`，`person` 是正确姓名
- [ ] 同一次浏览里再滚回页脚 → **不**产生第二条同卡 `people_impression`（去重生效）
- [ ] Clarity 的 Custom tags 里出现 `people_clicked`（可能有延迟）
- [ ] Board「推荐的人 · 点击转化」里三行都有数：Goal 转化率非 0（已有实测 `1 / 10` = 10%）、
      漏斗两步都渲染出 bar（实测各 100%、1 访客）、事件趋势图画出柱子且图例含
      `people_impression` 与 `people_click`（实测 24h 内有柱）
- [ ] Board「推荐的人 · 流量基线」里的 Metrics bar 有数（= 站点整体流量，非推荐位专有）
- [ ] 细分 `点过推荐位的人` 存在且条件为 `事件 = people_click`（重开编辑面板能看到）；
      叠加到概览是否有数**暂不作验收项**——2026-12-05 实测为 0，见 3.5 的说明

---

## 八、相关文件

| 文件 | 作用 |
|---|---|
| `js/analytics.js` | 统一埋点出口 `window.portfolioTrack`、推荐位曝光/点击 |
| `js/main.js` | 旧版首页渲染 `#peopleGrid`，输出 `data-person` / `data-person-rank` |
| `src/pages/index.astro` | Astro 版首页静态渲染同一批卡片（属性必须同名，否则埋点取不到人） |
| `data/people.json` | 名单真相源，改完跑 `python3 scripts/sync_people.py` |
| `tests/people-analytics.test.mjs` | 曝光去重、点击归因、属性缺失退化、版本串一致性 |
| `docs/observability-and-cms.md` | 全站埋点总表（本文是它的落地子集） |
