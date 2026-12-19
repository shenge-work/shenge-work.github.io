# 上锁态视觉规范 · 档案封条（SEALED FILE）

> Phase 1 视觉设计架构交付物 · 适用 `css/crypto-lock.css` / `js/crypto-lock.js` 的 `buildPanel()`
> 目标读者：Phase 3 前端落地。本文只定义视觉与结构规范，**不改动锁机制**。
> 现状基线：截图 `/tmp/lock-before-*.png`，预览 `http://127.0.0.1:8765/index.html`，commit `faa3395` 系。

---

## 0. 现状诊断（先对齐问题，再谈方案）

读代码 + 看截图后，确认并补充以下具体问题。标 ★ 的是代码级缺陷，不只是「不好看」：

| # | 现象 | 根因 |
|---|---|---|
| 1 | 像系统弹窗，压在内容中央，与站点纸面档案气质断裂 | `.clk-panel[role="dialog"]` + `translate(-50%,-50%)` + `text-align:center` + 440px 固定宽；站点本身是左对齐的 SEC.xx / MATRIX//… 档案语言 |
| 2 | 遮罩脏、廉价、彩色块隐约透出 | `blur(12px) saturate(.85)` + 12px 周期斜条纹 + 1px 噪点 + 仅 `rgba(255,252,244,.55)` 半透明底色；三层高频纹理叠加产生摩尔纹 |
| 3 | 小容器面板被裁切、阴影被裁、布局失稳 | `top/left:50%` + `translate(-50%,-50%)` 在面板高于容器时上下溢出；`8px 8px 0` 阴影在右下被切；`#resumeDeliver`（自动投递单按钮）只有按钮大小，却要塞下完整面板 |
| 4 | 多把锁同屏重复弹窗 | `apply()` 对 `findBox()` 返回的每个 box 都调一次 `buildPanel()`，`.work-upcoming` 多卡片 + 主/简历页共 6 把锁 → 一模一样的居中弹窗反复出现 |
| 5 | 只有一种静态视觉 | 仅 `.is-shake`；无 verifying / rejected / unsealed；`btn.disabled` 只有 `opacity:.5` |
| 6 | ★ 深色主题 / 反色区块失效 | `css/crypto-lock.css` 把 `rgba(20,19,17,x)` 与 `rgba(255,252,244,.55)` 写死。`noir` 主题 `--ink:#ECE7FF` / `--card:#1A1729`，深色纸 + 深色条纹 = 看不见，米白半透明膜 = 刺眼白雾 |
| 7 | ★ 页脚反色区反差错误 | `.footer { background: var(--ink) }` 是反色面，`.fp-card` 用 `var(--paper)` 浅底 + `var(--ink)` 墨边框；`#peopleGrid` 在此区域内，米白遮罩会在黑页脚上抹出一块脏灰。`#peopleGrid` 是 4 列单行网格（宽 ~900px，高 ~90px），属于「宽扁容器」，居中弹窗必然溢出 |
| 8 | ★ 两条 `font` shorthand 整条被浏览器丢弃 | `.clk-input { font: 600 14px/1.4 inherit; }` 与 `.clk-err { font: 700 12px/1.5 inherit; }`：`inherit` 不能作为 `font-family` 值出现在 `font` shorthand 中 → 声明非法，输入框/错误文案实际继承全局 16px/1.75，面板字号阶梯不成立 |
| 9 | `.clk--compact` 是死代码 | 定义了紧凑变体，但 `buildPanel()` 从不输出 `clk--compact`，也无人测量容器尺寸 |
| 10 | 语义错误 | `role="dialog"` 但无 `aria-modal`、无焦点陷阱、无 Esc 关闭、不阻断页面滚动 → 屏幕阅读器被误导为需关闭的模态框 |

---

## 1. 美学方向

### 一句话定位
**把「系统级弹窗」换成「贴在被封存卷宗上的档案封条」——锁态不是打断阅读的模态框，而是这份人才档案里的一张入库封条与骑缝章，持暗号者揭封。**

### 设计叙事
站点从头到尾是「人才档案系统」：`SEC.04` 章节号、`MATRIX//CAPABILITY-LEDGER` 台账编号、`WORK` 角标、网格纸档案封面（`.work-cover`）、40px 网格底纹、实心黑阴影、等宽 kicker、印章橙。现有 `dialog` 借的是**浏览器 / 操作系统**的视觉语言，而站点是**纸面 / 印刷 / 归档**的语言：两者虽然都用硬边框，但一个是「浮在页面之上」，一个是「印在纸里」。

改为封条后：

- **贴入而非浮起**：封条贴在容器内侧安全区，与容器共享边界，不再居中悬浮；左对齐排版，与 `.section-head` / `.exp-card` 一致。
- **盖章而非按钮**：左上角一枚方形橙章 + `FILE // SEALED` 等宽 kicker + 卷宗编号（`SEC.04 / 01` 之类，由 `lockDef.id` 派生），提供「藏私 / 暗号 / 邀请制」的仪式感，也顺手解决「多把锁同屏一模一样」——每把锁有唯一编号与不同密度。
- **口令栏是「揭封栏」**：表单与封条同处一张纸，不是弹窗里的控件组；输入聚焦时橙章由描边转实心，像盖章落定。
- **遮罩是「封套纸」而非「毛玻璃」**：不透明纸盖层 + 与 `.work-cover` 同族的 15–16px 网格纹，彻底盖住内容；防伪斜纹只在封条顶边一条 4px 高的**骑缝带**上出现，从「满屏噪点」降为「一处细节」。
- **宽扁容器用「横向封条」**：`#peopleGrid`、`#resumeDeliver`、`.work-upcoming` 这类容器不塞卡片，改用一条 ≤72px 高的横条（印记 + 标题 + 内联输入 + 按钮），像贴在卷宗边上的封条带。

### 设计原则（5 条，落地时逐条对照）
1. **纸面优先，不做浮层**：禁止 `position:fixed`、禁止整页遮罩、禁止 `role="dialog"`；一切变化发生在 `[data-clk="active"]` 容器内。
2. **一档一密度**：容器尺寸决定显示多少信息，不允许出现「同一套 440px 面板塞进所有容器」；分级依据必须是 **宽 × 高**，不能只看宽度。
3. **主题由变量派生，不写死色值**：任何 `rgba(20,19,17,…)` / `#fff` / `#C4112C` 都视为缺陷；`archive / blueprint / newsprint / noir` 四套主题与页脚反色面必须同时成立。
4. **阴影要能被看见，也要能被容下**：默认 4px 实心阴影，且容器内侧必须预留 `safe + shadow` 的空白；宁可降级为无阴影，也不接受被裁切。
5. **状态靠颜色 / 边框 / 文字，不靠位移堆叠**：抖动只保留一次、幅度 ≤4px；`prefers-reduced-motion` 下全部退化为颜色变化。

### 明确避免
- 避免玻璃拟态、`backdrop-filter` 大面积模糊、噪点滤镜、彩虹渐变、圆角、柔和投影（`box-shadow: 0 8px 24px rgba(...)`）。
- 避免再引入一套 `.seal-*` 新命名体系与现有 `.clk-*` 并存（CSS / JS 双份维护）；沿用 `.clk-*` 前缀做扩展。
- 避免整卡 hover 位移（现有 `.exp-card:hover` 已被 `[data-clk="active"]:hover` 抑制，不要在封条上再加）。
- 避免把 kicker 写成中文等宽长句（`SECURE · LOCKED` 这类纯英文等宽才成立）。

---

## 2. 色彩与材质

### 2.1 主题变量实际值（已核对 `css/style.css:2381-2410`）

| 变量 | archive（默认） | blueprint | newsprint | noir |
|---|---|---|---|---|
| `--paper` | `#F3EEE2` | `#E9F1F8` | `#F4EDDA` | `#100E1A` |
| `--card` | `#FFFCF4` | `#F5FAFE` | `#FAF5E6` | `#1A1729` |
| `--ink` | `#141311` | `#123A5C` | `#1C1812` | `#ECE7FF` |
| `--ink-soft` | `#4A463F` | `#48678A` | `#59503E` | `#8F87AD` |
| `--orange` | `#FF5A1E` | `#E03E36` | `#C4112C` | `#FF3D8F` |
| `--green` | `#1FA658` | `#2E8B57` | `#2F7D46` | `#9EE86B` |
| `--ink-rgb` | `20, 19, 17` | `18, 58, 92` | `28, 24, 18` | `236, 231, 255` |
| `--accent-text` | `#ffffff` | `#ffffff` | `#ffffff` | `#1A0A14` |
| `--shadow-sm` | `4px 4px 0 var(--ink)` | 同左 | 同左 | 同左 |

注意 `noir` 是**极性反转**主题：`--ink` 是浅色文字，`--card` 是深色纸。因此所有「墨色叠加」必须用 `color-mix(in srgb, var(--ink) …)` 或 `rgba(var(--ink-rgb), …)`，不能假定墨是黑的。

### 2.2 新增色板（HEX 为 archive 默认主题下的等效值，实现时一律写变量表达式）

| Token | 表达式 | archive 等效 | 用途 | 对 `--card` 对比度（四主题最低） |
|---|---|---|---|---|
| `--clk-surface` | `var(--card)` | `#FFFCF4` | 封条纸面 | — |
| `--clk-fg` | `var(--ink)` | `#141311` | 封条正文 / 边框 | 11.19:1（noir 14.55） |
| `--clk-muted` | `var(--ink-soft)` | `#4A463F` | 说明 / 脚注 / 编号 | 5.20:1 |
| `--clk-accent` | `var(--orange)` | `#FF5A1E` | **仅非文本**：印章底、骑缝带、焦点环、≥3px 线 | 3.04:1（非文本 ≥3:1 达标） |
| `--clk-accent-ink` | `color-mix(in srgb, var(--orange) 55%, var(--ink))` | `#953A18` | **小字强调文字**（kicker / 错误态标记 / 编号高亮） | 7.07:1 |
| `--clk-accent-text` | `var(--accent-text)` | `#ffffff` | 印章底上的字（见字号约束） | 3.12:1（仅用于 ≥19px/900 或图形符号） |
| `--clk-danger` | `color-mix(in srgb, var(--orange) 45%, var(--ink))` | `#7E3317` | 错误文案 / 错误态边框 | 8.25:1 |
| `--clk-ok` | `color-mix(in srgb, var(--green) 45%, var(--ink))` | `#195531` | 解锁成功标记 | 7.12:1 |
| `--clk-veil` | `var(--card)` | `#FFFCF4` | **不透明封套纸** | — |
| `--clk-grid-line` | `color-mix(in srgb, var(--clk-fg) 5.5%, transparent)` | ≈`rgba(20,19,17,.055)` | 网格纸纹（与 `.work-cover` 同族） | — |
| `--clk-hair` | `color-mix(in srgb, var(--clk-fg) 18%, transparent)` | ≈`rgba(20,19,17,.18)` | 分隔线 / 骑缝虚线 | — |
| `--clk-faint` | `color-mix(in srgb, var(--clk-fg) 4%, transparent)` | ≈`rgba(20,19,17,.04)` | 输入区底纹 | — |

**关键规则**：纯 `--orange` 在 archive 上对纸面只有 3.04:1，**不能用于 <19px 的文字**。现有 `.clk-kicker { color: var(--orange) }` 在 10px 上不达 AA → 改 `--clk-accent-ink`。橙章上的 `--accent-text` 在 archive 是 3.12:1，因此印章内只用 ≥19px/900 的单个字符（如「密」）或 ≥3px 的几何符号，不排 10px 小字。

### 2.3 反色面（页脚 `.footer-people`）极性翻转

`.footer` 底色是 `var(--ink)`，其内 `.fp-card` 是 `var(--paper)` 浅底 + `var(--ink)` 墨边。封条在该区域必须同步翻极性，否则会出现「黑页脚上一块米白膜」。

给 `.footer [data-clk="active"] .clk`（或显式 `[data-clk-invert]`）覆盖：

- `--clk-veil: var(--ink)` —— 封套纸与页脚同色，看不出边界
- `--clk-surface: var(--paper)` —— 封条与 `.fp-card` 同为纸张色
- `--clk-fg: var(--ink)` —— 边框墨色不变（noir 下 `--ink` 是浅色，与深色 `--paper` 封条正好反差）
- `--clk-muted`、`--clk-grid-line`、`--clk-hair` 由 `--clk-fg` 派生，自动跟随
- `--clk-accent` 保持不变（橙章在反色面上仍是站点统一强调色）

兜底：JS 可在 `apply()` 里用 `box.closest('.footer')` 判定并写 `data-clk-invert`；但 **CSS 作用域覆盖优先**，即使 JS 不写属性也成立。

### 2.4 遮罩做法（替换现有三层高频纹理）

```
.clk-cover 的最终质感 = 不透明纸 + 一层网格纹 + 一条骑缝带（位于封条上）
```

| 项 | 现状 | 规范值 |
|---|---|---|
| `backdrop-filter` | `blur(12px) saturate(.85)` | **默认移除**（`--clk-blur: 0px`）。纸已不透明，模糊无收益且拖慢 Safari / 造成 noir 下脏边。允许主题显式覆盖为 `blur(2px)`，上限 3px |
| 底色 | `rgba(255,252,244,.55)` | `--clk-veil`，**100% 不透明**，彩色块完全不透出 |
| 网格纹 | 无 | `repeating-linear-gradient(0deg, transparent 0 15px, var(--clk-grid-line) 15px 16px)` + 90deg 同款；15/16px 周期与 `.work-cover` 一致（站点已有 `.section-tint` 40px、`.work-cover` 16px 两级栅格，取后者） |
| 斜条纹 | 满屏 `-45deg` 12px 周期 `rgba(20,19,17,.05)` | **仅骑缝带**：`.clk-seam` 高 4px，`repeating-linear-gradient(-45deg, var(--clk-accent) 0 9px, transparent 9px 18px)`，18px 周期（对齐 `.work-cover-upcoming`），透明度由 `--clk-accent` 本身承载，不再叠半透明黑 |
| 噪点 | 1px 交叉斜纹 | **删除**（无信息量、产生摩尔纹、打印偶发脏点） |
| 遮罩自身层级 | `z-index:10` | `z-index:1`（局部层叠上下文内），`pointer-events:none` 保留 |

`@supports not ((backdrop-filter: blur(1px)) or (-webkit-backdrop-filter: blur(1px)))` 分支保留但简化：因为默认就不依赖模糊，该分支只需保证 `--clk-veil` 生效、不加任何额外条纹。

### 2.5 层级与阴影规则

- 局部层叠：`.clk { position:absolute; inset:0; z-index:5; pointer-events:none }` → `.clk-cover { z-index:1 }` → `.clk-panel { z-index:2; pointer-events:auto }`。**不要改 `[data-clk="active"]` 自身的 `z-index`**（会与页头 / `.theme-ctl`(89) / `.dl-overlay`(420) 打架）。
- 阴影阶梯：`lg: 6px 6px 0` / `md: 4px 4px 0`（对齐 `--shadow-sm`）/ `sm: 3px 3px 0` / `xs: none`。**上限 6px，禁用现有的 8px 与站点 `--shadow-lg` 的 10px**。
- 阴影色恒为 `var(--clk-fg)`，不加透明度、不加模糊；`--clk-shadow-x/y` 必须与实际偏移同步，供安全内边距计算。
- 「硬边框 + 实心阴影」保留，但边框统一 `2px`（现有 `.clk-panel` 2px 合适；站点 `--border` 是 3px、`--border-thick` 4px，封条比卡片轻一档才不像另一张卡）。

---

## 3. 字体与排版

### 3.1 字号阶梯（`lg` 档为基准；括号内为 `md / sm / xs` 的覆写）

| 元素 | font-family | size | weight | letter-spacing | line-height | 色 |
|---|---|---|---|---|---|---|
| `.clk-stamp` 印章字 | `var(--font-display)` | 20px (18 / — / —) | 900 | 0 | 1 | `--clk-accent-text` |
| `.clk-kicker` | `var(--font-mono)` | 10px (10 / 9.5 / —) | 700 | `.16em`（纯英文/数字专用） | 1.4 | `--clk-accent-ink` |
| `.clk-file` 卷宗编号 | `var(--font-mono)` | 10px (— / — / —) | 700 | `.08em` | 1.4 | `--clk-muted` |
| `.clk-title` | `var(--font-display)` | 20px (17 / 13.5 / 12.5) | 900 | `.01em` | 1.35 | `--clk-fg` |
| `.clk-lead` | `var(--font-cn)` | 13px (12.5 / — / —) | 400 | 0 | **1.75** | `--clk-muted` |
| `.clk-label`（视觉隐藏） | — | — | — | — | — | — |
| `.clk-input` | `var(--font-cn)` | 14px (13.5 / 13 / 13) | 500 | `.01em` | 1.4 | `--clk-fg`；placeholder 用 `--clk-muted` opacity `.8` |
| `.clk-btn` | `var(--font-cn)` | 13px (13 / 12.5 / 12.5) | 700 | `.06em` | 1.4 | `--clk-surface` on `--clk-fg` |
| `.clk-err` | `var(--font-cn)` | 12.5px (12 / 11.5 / 11.5) | 700 | `.01em` | 1.6 | `--clk-danger` |
| `.clk-foot` | `var(--font-cn)` | 11px (— / — / —) | 400 | `.02em` | 1.6 | `--clk-muted`，opacity `.8` |
| `.clk-status`（aria-live 播报） | 视觉隐藏 | — | — | — | — | — |

### 3.2 中文排版考量（硬约束）
- 中文正文行高 **≥1.7**（`.clk-lead` 1.75），中文标题行高 **1.35**，不要套英文的 1.2。
- 中文字距 **≤.02em**；`.16em` 字距只用于 `.clk-kicker` / `.clk-file` 这类纯 ASCII 内容。中文加宽字距会散、像验证码。
- **等宽字体只给英文 / 数字**：现有 `.clk-foot { font: … ui-monospace … }` 里是长中文句「仅对当次会话有效 · 关闭本页即重新上锁」，会 fallback 到系统中文字体导致字宽不均、忽宽忽窄 → 改用 `var(--font-cn)`。
- `font-family: var(--font-mono)` / `var(--font-tech)` / `var(--font-display)` 已在 `:root` 定义，`--font-display` 与 `--font-cn` 同为 `Noto Sans SC`，900 字重由 `css/noto-sans-sc.css` 提供；不要再手写字体栈。
- 禁止 `font: …/… inherit` 简写（见诊断 #8）；统一写成 `font-family` / `font-size` / `font-weight` / `line-height` 分条，或 `font: 700 10px/1.4 var(--font-mono)` 这种合法简写。
- 禁止 `-webkit-text-size-adjust` 覆写、禁止 `text-transform: uppercase` 作用于中文旁的白名单 kicker（kicker 内容本身写大写 ASCII 即可）。

### 3.3 对齐
封条内**全部左对齐**（`text-align:left`），kicker 行用 `display:flex; justify-content:space-between` 让编号靠右；页脚反色面同样左对齐。唯一居中：橙章内的单字、按钮内文字。现有 `text-align:center` 是「系统弹窗感」的主要来源之一。

---

## 4. 布局与尺寸

### 4.1 尺寸分级：`data-clk-size="lg | md | sm | xs"`

分级必须同时看 **宽 W 与高 H**（取 `box.getBoundingClientRect()` 的 content-box，扣掉 padding/border 后的可用区）：

| 档 | 触发条件 | 形态 | 典型容器 |
|---|---|---|---|
| `lg` | `W ≥ 640` **且** `H ≥ 280` | `--card` 卡片封条 | `.skills-grid`（大容器） |
| `md` | `W ≥ 420` **且** `H ≥ 200` | `--card` 紧凑封条 | `.exp-card`（中容器，宽但约 200px 高，边界档） |
| `sm` | `W ≥ 260` **且** `H ≥ 96` | `--band` 横向封条 | `#peopleGrid`（宽扁）、`.work-upcoming` 卡片、`#resumeDeliver`（`.actions-slot` 上锁时撑到 320×96） |
| `xs` | 其余（含 `H < 96` 或 `W < 260`） | `--band` 极简封条 | 窄屏单列卡片、极矮操作区 |

`--band` 形态的目标高度 **≤72px**（`xs` ≤56px），整行排布：`印章 | kicker+标题 | input | 按钮`，`clk-err` 以 `position:absolute` 贴在 band 下沿或用 `title`/`aria-live` 呈现，不撑高封条。

### 4.2 各档参数表

| 参数 | `lg` | `md` | `sm` | `xs` |
|---|---|---|---|---|
| 面板宽 | `min(400px, W − 2·safe − shadow-x)` | `min(360px, W − 2·safe − shadow-x)` | `min(720px, W − 2·safe − shadow-x)` | `W − 2·safe − shadow-x` |
| `min-width` | `0`（禁止固定 440px） | `0` | `0` | `0` |
| `padding` | `24px 26px` | `18px 20px` | `10px 14px` | `8px 10px` |
| `--clk-safe` | 12px | 12px | 8px | 6px |
| 阴影 | `6px 6px 0` | `4px 4px 0` | `3px 3px 0` | `none` |
| 显示项 | 印章 + kicker + 编号 + 标题 + lead + form + foot | 去掉编号/foot | 去掉 lead/foot/编号，kicker 缩写为 `SEALED` | 仅印章 + input + 按钮（标题可并入 sr-only） |
| `max-height` | `calc(100% − 2·safe − shadow-y)`；超出时面板内部 `overflow-y:auto` | 同左 | 不允许滚动，内容裁到一行 | 同左 |

### 4.3 定位方案：用 flex 取代 `top:50% + translate`

现状 `position:absolute; top/left:50%; transform:translate(-50%,-50%)` 是溢出裁切的根源，且 `.is-shake` 的 keyframes 里硬编码了 `translate(-50%,-50%)`，两者耦合。**改为**：

```
.clk {
  position: absolute; inset: 0; z-index: 5;
  display: flex; align-items: center; justify-content: flex-start;
  padding: var(--clk-safe)
           calc(var(--clk-safe) + var(--clk-shadow-x))
           calc(var(--clk-safe) + var(--clk-shadow-y))
           var(--clk-safe);
  pointer-events: none;
}
.clk-panel { position: relative; z-index: 2; pointer-events: auto;
             max-width: 100%; max-height: 100%; min-height: 0; }
```

- flex 居中 + padding 保证 `shadow` + `safe` 全程落在容器内，**阴影不被裁切、面板不上下溢出**。
- `lg` 档允许 `justify-content:center`（大容器内居中偏左更像封条贴在卷宗上，建议 `justify-content:flex-start` 并给 `margin-inline:auto` 做视觉居中；二选一，不要混用）。
- 关键收益：`.clk-panel` 不再有 `translate(-50%,-50%)`，`@keyframes clk-shake` 必须去掉该 translate（**前端落地必改，否则抖动时封条会跳到容器中心**）。

### 4.4 溢出自适应 / 尺寸分级的可行性建议

1. **主方案：JS `ResizeObserver` 分级**。`buildPanel(lockDef, box, index)` 里创建 `.clk` 后，用 `ResizeObserver` 观察 `box`，按上表写 `wrap.dataset.clkSize` 与 `wrap.dataset.clkShape`；首次同步用 `getBoundingClientRect()` 兜底。`apply()` 已有 `self.panels.push({box, el})`，可在 `remove()` 时一并 `observer.disconnect()`。理由：分级要读**高**，容器查询目前只能可靠查 inline-size；且需兼容 Astro 与静态 HTML 双通道、以及 `MutationObserver` 异步渲染后再挂锁的时序。
2. **渐进增强：`container-type: inline-size`**。可在 `[data-clk="active"]` 上加 `container-type:inline-size`（只约束 inline 轴，不改块高，对 `.skills-grid` 的 `1fr` 列宽无影响），用 `@container (max-width: 420px)` 做**微调**（如 band 内 input 换列），**不承担主分级**；并加 `@supports (container-type: inline-size)` 守卫。
3. **`@media (max-width: 640px)` 保留**：`lg/md` 降级为「输入框与按钮换行但仍在 card 内」，`sm/xs` 维持单行（宽度不够时按钮缩为图标 + sr-only 文字）。现有 `@media` 里 `.clk-form{flex-direction:column}` 只应作用于 card 形态，band 形态禁止换行（会撑爆 96px 高度）。
4. **不依赖 `backdrop-filter` 是否支持来判断形态**；分级与质感是两件事。
5. **多容器同一把锁**（`upcoming` 的 `.work-upcoming` 集合）：只给 `index === 0` 的容器渲染**完整可提交封条**（`.clk-panel` 保持 `--band` 或 `--card`），其余渲染 `.clk-panel--stub`（无 form，仅印章 + `同上暗号 · 已封存` + 编号），点击 stub 时把焦点/滚动导向主封条。**机制不变**：`remove()` 仍一次性移除全部 panels；`unlockById` 仍全量生效；只有主封条绑 `submit`。

### 4.5 与已有站内元素的冲突点
- `.exp-card::before` 是 46px 橙色左上角块 + `WORK` 角标，`position:absolute`，在 `z-index:auto`。封条盖在它上面是对的（内容应被封住），但封条自身左上角橙章不要与它重叠产生「两个橙块」：`md` 档把印章放在 `.clk-head` 内而不是绝对定位到封条左上角。
- `#peopleGrid` 在 `@media (min-width:1101px)` 下父级有 `padding-right:300px`（给 3D 角色留位），band 宽度应基于 `#peopleGrid` 自身实测宽度，不要用 `var(--wrap)` 推算。
- `.theme-ctl` z-index 89、`header` 等是**文档级**层叠；`.clk` 的 `z-index:5` 在容器局部层叠内，不会互相干扰。

---

## 5. 组件视觉状态

统一由 `.clk-panel` 上的 `data-clk-state` 驱动：`sealed`（默认）→ `verifying` → `rejected` / `unsealed`。JS 只需在 `_onSubmit` 里 `setAttribute` 三处，CSS 全部用属性选择器，不给元素叠 class。

| 状态 | 视觉 | 动效 |
|---|---|---|
| **sealed（锁定）** | 封套纸 + 16px 网格纹；封条 `--clk-surface` 底、`2px solid var(--clk-fg)`、分级阴影；橙章为 2px 橙描边 + `--clk-accent-ink` 字；kicker `FILE // SEALED`；顶部 4px 骑缝带 | 入场 `opacity 0→1` + `translateY(6px)→0`，`--clk-dur: 180ms`，`ease-out`，仅首次渲染；**不做 scale 放大**（弹窗感来源） |
| **hover（按钮）** | `.clk-btn:hover:not(:disabled)` 保留站点 `.sa-submit` 语言：`translate(-2px,-2px)` + `3px 3px 0 var(--clk-accent)`；封条/遮罩本身 hover **无变化** | `140ms` |
| **focus（聚焦）** | `.clk-input:focus-visible` / `.clk-btn:focus-visible`：`box-shadow: 0 0 0 2px var(--clk-accent)` + `outline: 2px solid transparent`（forced-colors 兜底）；同时 `[data-clk-state="sealed"]:focus-within` 让橙章由描边转**实心橙底 + `--clk-accent-text` 字**，像「盖章落定」 | `140ms` color/background |
| **verifying（校验中）** | `aria-busy="true"`；按钮 `disabled`、文案「核验中…」、`cursor:progress`；按钮底边 2px 橙线做 indeterminate 扫动（`translateX(-100%→100%)`，`900ms` linear infinite）；输入框 `readonly` 样式化但不清空 | 不加全屏遮罩、不让封条位移；`opacity` 保持 1，仅 `disabled` 态 `opacity:1`（现有 `.5` 会让文字对比度掉到不达标） |
| **rejected（错误）** | 边框与输入框左 3px 线变 `--clk-danger`；`.clk-err` 显示（`--clk-danger`，12.5px/700）；橙章变 `--clk-danger` 描边；输入框清空并聚焦（现有逻辑保留） | 抖动收敛为 `±4px`、`240ms`、`ease-out`、只播一次；`@keyframes` 不带 `translate(-50%,-50%)`。禁止重复抖动堆叠 |
| **unsealed（解锁成功）** | 封条边框/印章一次性切到 `--clk-ok`；盖层 `opacity:1→0`、封条 `translateY(-6px)` + `opacity→0`；`.clk-status` 播报「已揭封」 | `180ms`，结束后 DOM 由 `remove()` 删除 |
| **disabled / 降级** | 无 `backdrop-filter`、无 `color-mix` 时用 `@supports not` 分支的 `rgba(var(--ink-rgb), a)` 值；质感退化但**布局与状态逻辑不退化** | — |

### 动效与可访问性
- `--clk-dur: 180ms`（hover/focus 用 140ms，状态过渡 180ms，揭封 180ms）；**不超过 240ms**，避免「仪式感」变成等待。
- `@media (prefers-reduced-motion: reduce)`：所有 `transition` / `animation` → `none`；抖动、扫动、入场、揭封全部取消，仅保留颜色 / 边框 / 文字状态变化；`unsealed` 直接 `remove()`，不等待动画。
- `@media (forced-colors: active)`：状态差异不得只靠颜色，给 `rejected` 加 `outline: 2px dashed`、给 `verifying` 加 `outline-style: dotted`；阴影会被系统色覆盖，故边框是主信号。
- `aria-live`：`.clk-status` 用 `role="status"` / `aria-live="polite"`；`.clk-err` 保留 `role="alert"`；`hidden` 属性权威化规则（`style.css:51 [hidden]{display:none!important}`）已存在，直接复用 `[hidden]` 即可，不要另写 `.is-hidden`。

### 关于解锁成功态的时序（给前端的明确建议）
现有 `_onSubmit` 命中后立刻 `writeFlag → self.remove() → emit('unlock')`，DOM 瞬间消失，无法播放揭封动画。两种可选，**推荐 A**：

- **A（推荐）**：`writeFlag` 与 `emit` 的顺序 / 参数**完全不变**，只在 `writeFlag` 之后、`remove()` 之前插入 `panel.dataset.clkState='unsealed'` + `setTimeout(remove 与 emit, 180ms)`（reduced-motion 下 0ms）。事件 `crypto-lock:unlock` 延迟 ≤180ms 不影响现有监听者（现有监听用于埋点 / 凭证换取）。
- **B（零 JS 风险）**：不改时序，在 `document` 上监听 `crypto-lock:unlock`，对被解锁容器做一次 180ms 的「揭封闪光」（橙 → 纸色淡出）。视觉反馈弱一些，但完全不碰核心库。

---

## 6. CSS 变量清单（新增 / 复用）

**复用（只读，不重新定义）**：`--paper` `--card` `--ink` `--ink-soft` `--orange` `--green` `--ink-rgb` `--paper-rgb` `--accent-text` `--shadow-sm` `--font-cn` `--font-display` `--font-mono` `--border` `--wrap`。

**新增**（建议定义在 `.clk` 上，带 fallback；主题可在 `[data-theme="…"]` 或 `.footer` 作用域覆盖）：

```
/* 极性 / 材质 */
--clk-surface: var(--card, #FFFCF4);
--clk-fg: var(--ink, #141311);
--clk-muted: var(--ink-soft, #4A463F);
--clk-veil: var(--card, #FFFCF4);
--clk-grid-line: color-mix(in srgb, var(--clk-fg) 5.5%, transparent);
--clk-hair: color-mix(in srgb, var(--clk-fg) 18%, transparent);
--clk-faint: color-mix(in srgb, var(--clk-fg) 4%, transparent);
--clk-blur: 0px;

/* 功能色 */
--clk-accent: var(--orange, #FF5A1E);
--clk-accent-ink: color-mix(in srgb, var(--orange, #FF5A1E) 55%, var(--clk-fg));
--clk-accent-text: var(--accent-text, #ffffff);
--clk-danger: color-mix(in srgb, var(--orange, #FF5A1E) 45%, var(--clk-fg));
--clk-ok: color-mix(in srgb, var(--green, #1FA658) 45%, var(--clk-fg));

/* 几何 */
--clk-border-w: 2px;
--clk-shadow: 4px 4px 0 var(--clk-fg);
--clk-shadow-x: 4px;
--clk-shadow-y: 4px;
--clk-safe: 12px;
--clk-max-w: 400px;
--clk-seam-h: 4px;
--clk-stripe-period: 18px;
--clk-grid-period: 16px;

/* 动效 */
--clk-dur: 180ms;
--clk-dur-fast: 140ms;
```

**降级写法**（与 `css/secure-access.css:22-27` 的既有做法保持一致）：把 `color-mix` 声明包在 `@supports (color: color-mix(in srgb, red, blue))` 里；`@supports not (...)` 分支用 `rgba(var(--ink-rgb, 20, 19, 17), .055)` 等主题化 RGB，功能色降级为 `var(--ink)` / `var(--orange)`（不做混色）。**不要**在降级里写死 `20,19,17` 之外的任何主题值。

---

## 7. DOM 结构建议（`buildPanel()` 调整清单）

现状结构（保留类名可最小化 JS 改动）：

```
.clk
├─ .clk-cover[aria-hidden]
└─ .clk-panel[role=dialog]
   ├─ .clk-kicker / .clk-title / .clk-lead
   ├─ .clk-form > .clk-input + .clk-btn
   ├─ .clk-err[role=alert][hidden]
   └─ .clk-foot
```

**建议结构**（加粗 = 新增，删除线语义 = 改名/改属性）：

```
.clk[data-clk-size="lg|md|sm|xs"][data-clk-invert?]
├─ .clk-cover[aria-hidden="true"]                     保留
└─ .clk-panel.clk-panel--card | .clk-panel--band | .clk-panel--stub
   [role="group" aria-labelledby=<id>-title]          ← 去掉 role="dialog" / aria-label
   [data-clk-state="sealed"]                           ★新增状态属性
   ├─ **.clk-seam[aria-hidden]**                       4px 骑缝带
   ├─ **.clk-head**                                    flex, space-between
   │  ├─ **.clk-stamp[aria-hidden]**                   橙章（"密" / SEALED 单字）
   │  ├─ .clk-kicker                                  文案改 `FILE // SEALED`（可配）
   │  └─ **.clk-file**                                卷宗编号，如 `SEC.04 / 01`，由 id 派生
   ├─ .clk-title           → 改用 h3/p 语义，带 id 供 aria-labelledby
   ├─ .clk-lead            → 带 id 供 aria-describedby
   ├─ .clk-form
   │  ├─ **label.clk-label[for]**                     视觉隐藏（`sr-only`），可访问性
   │  ├─ .clk-input        → 加 id / aria-describedby（指向 foot 或 err）
   │  └─ .clk-btn          → 内包 **.clk-btn-label** 便于 verifying 换文案
   ├─ .clk-err[role="alert"][hidden]                  保留
   ├─ .clk-foot                                       保留（文案由 ux-designer 定）
   └─ **.clk-status[role="status"][aria-live="polite"]**  视觉隐藏，播报核验/揭封
```

调整要点：

1. **保留 `.clk-panel` 根类名**：`shake()` 与 `_onSubmit()` 都查询 `.clk-panel`；用 `--card/--band/--stub` BEM 修饰类表达形态，比另起 `.seal-*` 命名体系安全。`.clk--compact` 死代码删除，由 `--card` 的 `md` 档接替。
2. **去掉 `role="dialog"`**：无 `aria-modal` / 焦点陷阱 / Esc 关闭，语义错误；改 `role="group"` + `aria-labelledby`（+ `aria-describedby`）。封条是文档的一部分，不是模态框——这也正是本次美学定位的关键。
3. **状态属性放 `.clk-panel`**（`data-clk-state`），尺寸属性放 `.clk`（`data-clk-size`），二者不要混在一个元素上。
4. **新增 `buildPanel(lockDef, box, index)` 第三参数**：用于 `upcoming` 多容器的主/副封条判定（`index===0` 出完整可提交封条，其余出 stub）。`apply()` 里已有 `.forEach`，传 index 成本为零；`remove()` 遍历 `panels` 的结构不变。
5. **卷宗编号**：优先由 `lockDef.id` + `index` 生成稳定编号（如 `skills → SEC.04 / 01` 的映射可放在适配层 `data-clk-file`），也可新增 `lockDef.file` 字段（不影响 `normalizeLock` 的现有字段）。目的是让同屏多把锁不再「一模一样」。
6. **不要新增任何带 `pointer-events:auto` 的装饰元素**；`pointer-events` 策略保持 `.clk` none / `.clk-panel` auto 两级，确保 `[data-clk="active"] > *:not(.clk) { pointer-events:none }` 的防绕过逻辑不失效。

---

## 8. 必须保留的约束（验收红线）

1. **主题变量驱动**：所有颜色 / 纹理由 `--ink / --card / --paper / --ink-soft / --orange / --green / --ink-rgb / --paper-rgb / --accent-text / --shadow-*` 派生；禁止 `rgba(20,19,17,x)`、`rgba(255,252,244,.55)`、`#fff` 输入底、`#C4112C` 错误色、`#B8860B` 等待色等写死值。`archive / blueprint / newsprint / noir` 四主题 + `.footer` 反色面必须逐套目视过一遍。
2. **`@media print`**：保留现有 `@media print { .clk-cover, .clk-panel { display:none !important } }`，并补 `.clk { display:none !important }`；只隐藏遮罩与封条，**不得顺手隐藏被锁内容**（内容可见性由站点既有打印规则决定）；打印下不引入 `overflow` / `position` 变更。
3. **`@supports` 降级**：`backdrop-filter` 降级分支保留（简化为不透明 `--clk-veil`）；新增 `color-mix` 降级分支用 `rgba(var(--ink-rgb), a)`；容器查询需 `@supports (container-type: inline-size)` 守卫；`[hidden] { display:none !important }` 沿用全局规则。
4. **不破坏现有锁机制**：以下一律不动 ——
   `[data-clk="active"]` 与 `data-crypto-lock` 声明式挂载、`registry/instances`、`normalizeLock` 字段、`GLOBAL_KEYS` / `localKeys` / `canUnlock` / `sha256Hex`、`sessionStorage|localStorage` 与 `storage:'session'|'local'`、`?key=|?k=` 直达与 `stripUrlKey`、`MutationObserver` 等待异步内容、`buildPanel()` 返回单个 `.clk` 包裹层、`apply()` 对 `toBoxList(findBox())` 逐份 `appendChild`、`remove()` 逐份 remove + `delete box.dataset.clk`、`emit('lock'|'unlock')` 与 `crypto-lock:*` CustomEvent、`onUnlock` 回调、以及 `[data-clk="active"] > *:not(.clk){pointer-events:none}` 的防绕过冻结。
5. **版本号 bump**：改动 `css/crypto-lock.css` 或 `js/crypto-lock.js` 后，须同步 `?v=20261218b` → 新值，涉及 8 处：`index.html:28,524`、`resume.html:19,1809`、`src/pages/index.astro:116,804`、`templates/resume.template.html:16,1661`。静态 HTML 与 Astro 双通道、模板与生成页必须一致。
6. **不新增依赖 / 构建步骤**：纯 CSS + 原生 JS，不引入框架、不引入图片资源（纹理由 CSS gradient 生成，保证打印 / 离线 / 深色主题一致）。
7. **可访问性不倒退**：`role` 修正、`label[for]`、`aria-describedby` / `aria-labelledby` / `aria-live` 为新增项；`:focus-visible` 焦点环必须可见；`prefers-reduced-motion` 与 `forced-colors` 分支必须存在。

---

## 9. 前端落地验收清单

- [ ] 四主题 × 四类容器（`.skills-grid` / `.exp-card` / `#peopleGrid` / `#resumeDeliver`）逐格截图，无溢出、无阴影裁切、无脏条纹。
- [ ] `noir` 主题下遮罩不出现白雾；`.footer` 内封条与 `.fp-card` 同极性。
- [ ] 四个尺寸档都能触达（可用 DevTools 手动给 `.clk` 写 `data-clk-size` 验证）；`xs` 高度 ≤56px。
- [ ] `.clk-form` 在 `sm/xs` 不换行；`@media (max-width:640px)` 只影响 card 形态。
- [ ] `sealed / verifying / rejected / unsealed` 四态可复现，抖动时封条不跳位。
- [ ] `prefers-reduced-motion: reduce` 下无任何位移动画。
- [ ] 打印预览里遮罩与封条均消失、内容排版无变化。
- [ ] 解锁流程（正确暗号 / 错误暗号 / `?key=` 直达 / 刷新后 session 保持）与改动前一致。
- [ ] 8 处 `?v=` 已 bump 且四份入口引用一致。
