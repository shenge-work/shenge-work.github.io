# 上锁态体验规范 · 揭封流程与文案体系（SEALED FILE / UX）

> Phase 2 体验设计交付物 · 适用 `js/crypto-lock.js`（`buildPanel()` / `_onSubmit()` / `normalizeLock()`）、`js/skills-lock.js`、`js/resume-lock.js`、`css/crypto-lock.css`
> 目标读者：Phase 3 前端落地、主理人验收。本文只定义**体验、流程、文案与可访问性契约**，不改动锁机制。
> 上游约束：`docs/lock-visual-spec.md`（375 行，Phase 1 视觉规范，全部遵守，不推翻）。本文中的格位名、尺寸档、状态属性、DOM 结构均与之一一对应。
> 现状基线：截图 `/tmp/lock-before-*.png`，预览 `http://127.0.0.1:8765/index.html` 与 `/resume.html`。

---

## 0. 本文要回答的问题

用户原话：「上锁之后的页面显示 体验 没那么美观 没那么友好 请优化」。Phase 1 解决「不美观」（弹窗 → 档案封条），**本文解决「不友好」**：不知道这卷是什么、不知道暗号从哪来、不知道输完会发生什么、每把锁都要重输一遍、读屏与键盘用户被当成模态框对待。

一句话体验目标：**把「被拦住」改写成「被邀请」——封条说明封了什么、为什么封、暗号怎么拿到、揭封后会怎样，并且只让访客揭一次。**

---

## 1. 体验目标与原则

把「不友好」拆成 5 类可验证的问题，逐条给对策与验收口径。

| # | 体验问题（现状证据） | 设计对策 | 可验证的验收口径 |
|---|---|---|---|
| **P1 认知负担** | 6 处封条共享同一套 `SECURE · LOCKED` + 「XX已上锁」+「这部分内容当前未公开，输入暗号口令解锁查看。」；同屏 4 把锁看起来像 4 个一模一样的报错弹窗 | ① 每卷有独立 `.clk-file` 卷宗编号（纯 ASCII 等宽）；② 标题改为「<卷名> · 已封存」，明确「封的是什么」；③ lead 第一句说清这卷内容与封存原因（尤其 `people` 涉及他人、`resume-actions` 是「动作」不是「内容」）；④ 四档密度不同 | 同屏任意两把锁的 `file` + `title` + `lead` 首句不完全相同；`lg/md/sm/xs` 四档可见格位符合 Phase 1 §4.2 |
| **P2 引导缺失** | 界面完全没说「暗号从哪来」，也没说全局暗号 / 局部暗号的存在，访客只能对着输入框猜 | ① lead 里放固定软引导句「暗号由我另行告知，此页不留线索；想看的话，可从站点联系方式找我要」；② 明确告知「持通册暗号揭封，本页其余封条也会一并开启」；③ 错误文案给退出路径（找我拿暗号），不鼓励反复试 | 仅看封条（不看源码 / 不问人）就能回答「这卷是什么」「暗号去哪拿」「揭一次够不够」三个问题；**不得**出现任何真实口令、口令片段、或与 `js/skills-lock.js` 注释中口令相近的短语 |
| **P3 反馈缺失** | 命中后 `writeFlag → remove() → emit()` DOM 瞬间消失；校验中只有 `btn.disabled` + `opacity:.5`；错误只有抖动 +「暗号不对，再试试。」 | ① 四态 `sealed / verifying / rejected / unsealed` 各有可见文字变化；② `.clk-status[role=status]` 播报核验 / 揭封 / 联动；③ 揭封成功后有一条**可见的**联动提示（见 §4.3）；④ 焦点不因 DOM 移除而丢到 `body` | 慢放（DevTools CPU 4×）可完整看到「揭封」→「核验中…」→「已揭封 / 没对上」；读屏可听到每个状态；`unsealed` 后 `document.activeElement` 不是 `body` |
| **P4 重复劳动** | 全局暗号在代码里是「一把钥匙开所有锁」，但界面要求每把锁各输一次；`upcoming` 多张卡还重复渲染同样面板 | ① 命中**通册暗号**时由适配层联动揭开本页其余封条（§4.2）；② 单卷暗号只揭对应一卷，保持按人分发的意图；③ `index===0` 出主封条，其余出无 form 的 `--stub`，点击导向主封条（§4.4） | 输入通册暗号一次 → 本页所有封条消失且出现一次联动提示；输入单卷暗号 → 只有该卷消失；`upcoming` 的多张卡只有 1 个可提交表单 |
| **P5 无障碍** | `role="dialog"` 却无 `aria-modal` / 焦点陷阱 / Esc；输入只有 `aria-label` 无 `label[for]`；无 `aria-describedby`、无 `aria-live`；`text-align:center` + 中文等宽脚注 | ① `role="group"` + `aria-labelledby` / `aria-describedby`；② 视觉隐藏 `label.clk-label[for]`；③ `role=alert` 只管错误、`role=status` 只管进度与结果，`aria-busy` 只加在 `.clk-form`；④ 焦点顺序、归还、可见焦点环的完整路径（§5.4、§7.3） | 键盘仅用 Tab/Enter/Esc 可完成「定位 → 输入 → 揭封 / 纠错 → 焦点归位」；读屏不误报为对话框；`forced-colors` / `prefers-reduced-motion` 下所有状态仍有**文字**信号 |

**贯穿原则（Nielsen 启发式对应）**
- **系统状态可见**：核验、失败、成功、联动四态都有文字，不只靠颜色 / 抖动。
- **系统与真实世界匹配**：档案语汇（卷 / 封条 / 揭封 / 核验 / 卷宗编号），不用安全产品腔。
- **用户控制与自由**：Esc 可清空退回；错误后自动回输入框；揭封后焦点有明确落点。
- **一致性与标准**：placeholder、按钮、错误、status 模板全站统一；仅「卷名 / 内容描述」逐锁变化。
- **防错**：空输入不进入核验；文案给「去哪拿暗号」的退出路径；不给次数 / 锁定 / 警告。
- **识别而非回忆**：暗号本身必须回忆，但「要做什么、去哪拿、揭一次够不够」全部写在界面上。
- **美观与简约的极简设计**：`lg/md` 说完整，`sm/xs` 只留一句 sr-only 摘要 + 短标题，不把长句塞进横条。

---

## 2. 文案基调与格位契约

### 2.1 语气规则（写文案与验收都按这 6 条）
1. 人称用「你」，不用「用户 / 访客 / 您」；主动给出路（「想看的话，可从站点联系方式找我要」），不命令、不道歉、不卖萌。
2. 动词统一：**封存 / 已封存 / 揭封 / 核验 / 对上 / 收在卷里**。标题不用「已上锁」，按钮不用「解锁」。
3. 禁用词：`密码错误`、`认证失败`、`访问受限`、`权限不足`、`非法`、`禁止`、`警告`、`尝试次数`、`已被锁定`、`请联系管理员`、`系统检测到`；禁用感叹号、波浪号、emoji、「哦 / 啦 / 呀」。
4. **不得泄露明文或暗示具体口令**：不出现「喝杯咖啡」「聊聊」「最近在忙什么」「筹划什么」「推荐的人」以外的口令语义联想；`people` 的卷名「推荐的人」是区块本名，允许出现在标题/status，但**不得**把它写成对口令的提示。
5. 中文标点全角；`.clk-kicker` / `.clk-file` 只用大写 ASCII + 数字 + `//` + `/`，交给等宽字体；中文正文行高 ≥1.7、字距 ≤.02em（Phase 1 §3.2）。
6. 长度预算（按 Phase 1 字号阶梯折算，超出即视为排版缺陷）：

| 格位 | lg | md | sm | xs |
|---|---|---|---|---|
| `.clk-title` / 卷名 | ≤ 14 字 | ≤ 12 字 | ≤ 5 字（bandTitle） | sr-only，同 bandTitle |
| `.clk-lead` | ≤ 78 字（≈3 行） | ≤ 72 字（≈3 行） | 不显示，改用 sr-only `bandLead` | 同 sm |
| `bandLead`（sr-only / title 提示） | — | — | ≤ 24 字 | ≤ 24 字 |
| `.clk-input` placeholder | ≤ 6 字 | ≤ 6 字 | ≤ 3 字 | ≤ 2 字 |
| `.clk-btn-label` | ≤ 4 字 | ≤ 4 字 | ≤ 2 字 | ≤ 2 字 |
| `.clk-err` | ≤ 18 字 | ≤ 16 字 | ≤ 9 字（绝对定位，不撑高） | ≤ 9 字 |
| `.clk-foot` | ≤ 44 字（≈2 行） | 隐藏但留在 a11y 树 | 隐藏但留在 a11y 树 | 隐藏但留在 a11y 树 |
| `.clk-status` | ≤ 34 字 | 同左 | 同左 | 同左 |

### 2.2 格位契约（与 Phase 1 §7 DOM 结构的映射）

| 格位 | 数据来源 | 语义职责 | band / xs 隐藏时如何不丢信息 |
|---|---|---|---|
| `.clk-kicker` | `lockDef.kicker`（card）/ `bandKicker`（band） | 纯 ASCII 状态标识 | `sm` 缩写为 `SEALED`；`xs` 隐藏，由橙章 + sr-only 标题承载 |
| `.clk-file` | `lockDef.file`（+ index 序号） | 卷宗编号，区分同屏多卷 | `md/sm/xs` 视觉隐藏；编号写进 `aria-labelledby` 的 sr-only 后缀或 `title` 提示，不参与可访问名重复朗读 |
| `.clk-title` [id] | `lockDef.title`（card）/ `bandTitle`（band） | `aria-labelledby` 目标，说清封了什么 | 两套文本**同时存在于 DOM**，用 CSS 切换显隐；`xs` 的标题走 sr-only，不用 `display:none` |
| `.clk-lead` [id] | `lockDef.lead` | `aria-describedby` 目标，含软引导 + 通册联动说明 | band 用 sr-only `.clk-band-lead` [id]（内容 = `bandLead`）接替 `aria-describedby`，并给 input 加 `title` 属性供指针用户悬浮查看 |
| `.clk-foot` [id] | `lockDef.foot`（缺省取核心按 storage 生成的默认值） | 会话边界说明，被 input 的 `aria-describedby` 引用 | 用 sr-only clip 隐藏而非 `display:none`，确保引用仍生效 |
| `label.clk-label[for]`（sr-only） | 核心模板生成 | 输入框可访问名 | 任何档位都保留；文案 `<卷名>的暗号` |
| `.clk-input` placeholder | `lockDef.placeholder` / `bandPlaceholder` | 视觉提示，**不替代 label** | band 用短版；引导信息由 `bandLead` + title 承担 |
| `.clk-btn-label` | 核心默认值 + 状态覆写 | 动作名 / 核验进度 | ≤2 字短版 + sr-only 补充（如 `揭封` + `查看本卷内容`） |
| `.clk-err[role=alert]` | 核心错误文案表（§8） | **只播报错误** | band 绝对定位贴下沿，不改封条高度；短版文案 |
| `.clk-status[role=status][aria-live=polite]`（sr-only） | 核心状态文案表（§5.3） | **只播报进度与结果** | 任何档位都保留；不得放在 `aria-busy="true"` 子树内 |
| `.clk-stamp`（aria-hidden） | 核心固定「密」 | 图形信号 | 保留，`xs` 也不删 |
| `.clk-panel--stub` | `lockDef.stubText`（缺省核心默认值） | 无 form 的导向控件 | 见 §4.4 |

**硬规则**：`aria-labelledby` / `aria-describedby` 引用的元素只能用 sr-only clip 隐藏，**不能 `display:none` / `visibility:hidden` / `hidden`**；`[hidden]` 只用于 `.clk-err` 这类「不出现时不该被读到」的内容（沿用全局 `[hidden]{display:none!important}`）。

---

## 3. 完整文案表

### 3.1 全局默认（应作为 `crypto-lock.js` 的 DEFAULTS，见 §10.2）

| 场景 | 文案 |
|---|---|
| kicker（card） | `FILE // SEALED` |
| kicker（band） | `SEALED` |
| 印章字 | `密`（`aria-hidden="true"`） |
| placeholder（card） | `填入暗号` |
| placeholder（band sm / xs） | `暗号` |
| 按钮 · sealed（card） | `揭封查看` |
| 按钮 · sealed（band） | `揭封`（配 sr-only `查看本卷内容`） |
| 按钮 · verifying | `核验中…` |
| `label.clk-label` 模板 | `<卷名>的暗号`（卷名取 `bandTitle`，避免长标题把可访问名撑长） |
| foot（默认 `session`） | `本次浏览内保持揭封，关掉页面会重新封好` |
| foot（`storage:'local'`） | `已记在这台设备上，下次来仍保持揭封` |
| stub 默认 | `同上暗号 · 已封存`（+ sr-only `，回车或点击前往第一张可揭封的封条`） |
| status · verifying | `正在核验暗号…` |
| status · unsealed（单卷） | `<statusName>已揭封，本卷内容可查看。` |
| status · unsealed（通册，**仅作无 `.clk-note` 时的兜底**） | `<statusName>已揭封，本页其余 N 处封条也一并开启。`；有可见 `.clk-note` 时封条内改用单卷版，避免同一意思播两遍 |
| status · stub 导向 | `已定位到第一张可揭封的封条，请输入暗号。` |
| 可见联动提示 `.clk-note` | `已一并揭开本页其余 N 处封条` |

> `foot` 分 session / local 两版是**准确性要求**：现状 6 把锁均为默认 session，但核心支持 `storage:'local'`，文案不能对 local 锁谎称「关掉页面会重新封好」。

### 3.2 六把锁 · `lg/md` 卡片版（card）

`file`、`kicker` 沿用全局模板（kicker 可逐锁覆盖，一般不覆盖）。`foot` 全部沿用全局默认 session 版，表中不再重复。

| # | 锁 / 页 | `file` | `title` | `lead` | placeholder | 按钮 | 错误（首次） | `statusName` |
|---|---|---|---|---|---|---|---|---|
| 1 | `skills` · index | `SEC.04 / 01` | `专业技能 · 已封存` | `这卷能力台账暂未公开。暗号由我另行告知，此页不留线索；想看的话，可从站点联系方式找我要。持通册暗号揭封，本页其余封条也会一并开启。` | `填入暗号` | `揭封查看` | `暗号没对上，再核一下。` | `专业技能` |
| 2 | `exp-latest` · index | `SEC.03 / 01` | `最新工作经历 · 已封存` | `最近这一段先收在卷里。暗号由我另行告知，想看的话可从站点联系方式找我要；持通册暗号揭封，本页其余封条也会一并开启。` | `填入暗号` | `揭封查看` | `暗号没对上，再核一下。` | `最新工作经历` |
| 3 | `upcoming` · index（多容器） | `SEC.02 / 02` | `规划中的作品 · 已封存` | `这几张还是草图，先封着。暗号由我另行告知，想看的话可从站点联系方式找我要；持通册暗号揭封，本页其余封条也会一并开启。` | `填入暗号` | `揭封查看` | `暗号没对上，再核一下。` | `规划中的作品` |
| 4 | `people` · index（页脚反色面） | `FP.09 / 01` | `推荐的人 · 已封存` | `这份名单涉及他人，先不摊开。暗号由我另行告知，想看的话可从站点联系方式找我要；持通册暗号揭封，本页其余封条也会一并开启。` | `填入暗号` | `揭封查看` | `暗号没对上，再核一下。` | `推荐的人` |
| 5 | `exp-latest` · resume（**复用 #2 同一套文案/编号语义**） | `RSM.03 / 01` | `最新工作经历 · 已封存` | 同 #2（「本页」在简历页指简历页的两卷，语义仍然成立） | `填入暗号` | `揭封查看` | `暗号没对上，再核一下。` | `最新工作经历` |
| 6 | `resume-deliver` · resume | `RSM.08 / 01` | `自动投递 · 已封存` | `投递会带着简历 PDF 和材料直接发到对方邮箱，所以先收在卷里。暗号由我另行告知，想用可从站点联系方式找我要；持通册暗号揭封，本页其余封条也会一并开启。` | `填入暗号` | `揭封查看` | `暗号没对上，再核一下。` | `自动投递` |

**为什么这样写**：#2/#5 是同一段经历在两页的复用，文案与 `statusName` 完全一致，避免同一内容两种叫法（一致性）；#4 给出「涉及他人」的封存理由，把「凭什么锁我」的抵触降到最低；#6 明确「是投递这个动作不能点」（导出 / 长图已公开），避免用户以为锁错了地方；#3 说明「还是草图」，降低期待落差。

### 3.3 六把锁 · `sm/xs` 横条版（band）

band 只剩 `印章 | kicker+标题 | input | 按钮`，`.clk-err` 绝对定位贴下沿。**`bandTitle` 只留卷名，`bandLead` 走 sr-only / `title` 提示**，`foot` 走 sr-only 保留给 `aria-describedby`。

| # | `bandKicker` | `bandTitle`（sm 可见 / xs sr-only） | `bandLead`（sr-only，≤24 字） | `bandPlaceholder` | `bandBtn` | band `err`（≤9 字） | band `status` / 播报 |
|---|---|---|---|---|---|---|---|
| 1 | `SEALED` | `专业技能` | `暗号由我另行告知；通册暗号可一并揭封` | `暗号` | `揭封` | `没对上，再核一下` | 同 §3.1 全局 status 表，`statusName=专业技能` |
| 2 | `SEALED` | `最新经历` | `暗号由我另行告知；通册暗号可一并揭封` | `暗号` | `揭封` | `没对上，再核一下` | `statusName=最新工作经历` |
| 3 | `SEALED` | `筹备作品` | `还是草图，暗号由我另行告知；通册暗号可一并揭封` | `暗号` | `揭封` | `没对上，再核一下` | `statusName=规划中的作品` |
| 4 | `SEALED` | `推荐名单` | `名单涉及他人，暗号由我另行告知` | `暗号` | `揭封` | `没对上，再核一下` | `statusName=推荐的人` |
| 5 | `SEALED` | `最新经历` | `暗号由我另行告知；通册暗号可一并揭封` | `暗号` | `揭封` | `没对上，再核一下` | `statusName=最新工作经历` |
| 6 | `SEALED` | `简历操作` | `导出、长图、投递待揭封；暗号由我另行告知` | `暗号` | `揭封` | `没对上，再核一下` | `statusName=简历操作` |

> 1/2/3/5 统一用 `暗号由我另行告知；通册暗号可一并揭封`（19 字）；4「名单涉及他人」、6「导出、长图、投递待揭封」保留独有价值信息，不再压短。全部 ≤24 字。

### 3.4 band 信息不丢失的三条兜底（必须同时实现）

1. **可访问名**：`label.clk-label[for]` = `<bandTitle>的暗号`（如「简历操作的暗号」），`aria-labelledby` 指向 `.clk-title`（sr-only 时用 bandTitle 文本）。
2. **可访问描述**：input 的 `aria-describedby` 指向 sr-only `.clk-band-lead`[id]（= `bandLead`）与 sr-only `.clk-foot`[id]（会话边界）；**不要再指向被隐藏的 `.clk-lead`**，避免重复朗读。
3. **指针用户**：band input 加 `title` 属性 = `bandLead + '；' + foot`（浏览器原生 tooltip，不改高度）。键盘 / 读屏用户由 1/2 覆盖，`title` 只是补充，不作为唯一渠道。

> 降级方案（可选增强，非必做）：若 `sm/xs` 所在 section 有 `.section-head`，适配层可在标题下追加一行 `暗号由我另行告知`（≤10 字、不进封条、不占 band 高度）。**不要**为了塞引导句而抬高 band 或让 `.clk-form` 换行。

---

## 4. 「一把钥匙开所有锁」的信息架构

### 4.1 现状机制与用户心智的错位
- 代码事实：`canUnlock(lockDef, hash)` = `GLOBAL_KEYS` 命中 **或** 该锁 `localKeys` 命中；但 `_onSubmit` 只 `writeFlag(self.lockDef.id)`，所以「全局暗号」实际含义是**每个封条都认这把钥匙**，而不是「输一次全开」。
- `boot()` 的 `?key=` 直达路径会遍历 `registry` 对所有 `canUnlock` 的 id 调 `unlockById`，已经具备「一次全开」的行为；手动输入路径没有。
- 用户心智：既然是「一把钥匙开所有锁」，就不该被要求揭四次封。

### 4.2 IA 决策（明确取舍）

**决策：命中通册（全局）暗号时，自动揭开本页其余封条；命中单卷（局部）暗号时，只揭对应那一卷；不跨页传播。**

| 维度 | 理由 |
|---|---|
| 为什么自动全解（通册） | ① P4 重复劳动是本次「不友好」的主诉；② 与代码里既有的 `GLOBAL_KEYS` 语义、以及 `?key=` 直达已有行为一致，不引入新权限；③ **安全边界**：这是礼貌门禁而非密码学保护（内容在静态资源里），自动揭封只是把「用户手动重复 4 次」变成「系统代劳」，没有扩大任何可访问范围；④ 只用 `CryptoLock.unlock(id)` / `crypto-lock:unlock` 事件即可，**不改核心库** |
| 为什么单卷不自动全解 | `localKeys` 的用途是「便于按人分发」（适配层注释原文）。若单卷暗号顺带开全站，等于把「给 A 看这一卷」变成「给 A 看全部」，违背分发者意图，且会让访客以为自己拿到了通册暗号 |
| 为什么不跨页 | `registry` 本身是按页注册的；跨页写 flag 会让「这一页没揭过」却直接放行，且两页 `exp-latest` 已共享同一 flag，无需额外处理。跨页一致性由 `?key=` 直达与 session flag 自然承担 |
| 不泄露机制细节 | 界面只说「通册暗号 / 单卷暗号」这层**用户可理解的档案语汇**；不出现 `GLOBAL_KEYS`、`localKeys`、SHA-256、哈希、存储键、注册表名、按键分发逻辑等实现词 |

**文案层如何让用户理解（三处，逐级加强）**
1. 卡片 `lead` 末句（可见）：`持通册暗号揭封，本页其余封条也会一并开启。` —— 条件式、诚实，单卷暗号持有者不会被误导。
2. 横条 `bandLead`（sr-only + title）：`通册暗号可一并揭封`。
3. `foot`（card 可见 / 其它档 sr-only）只讲会话边界；联动说明不重复写进 foot，避免 `aria-describedby` 同时引用 lead 与 foot 时读屏把同一句读两遍。
4. 揭封后的联动反馈（可见 + 播报）：见下。

### 4.3 联动反馈（适配层实现，不碰核心库）

```
document.addEventListener('crypto-lock:unlock', (e) => {
  const { id, hash } = e.detail;             // emit('unlock', id, hash) 已携带命中哈希
  if (!hash || !GLOBAL_KEYS.includes(hash)) return;   // 单卷暗号 / 传播产生的空哈希事件，直接返回
  if (seen.has(hash)) return; seen.add(hash);          // 每个哈希只提示一次，兼容 ?key= 直达的多次 emit
  let n = 0;
  LOCKS.forEach(({ id: other }) => {
    if (other === id || CryptoLock.isUnlocked(other)) return;
    CryptoLock.unlock(other);                           // 不传 hash → detail.hash === '' → 不会递归
    n++;
  });
  if (n > 0) showNote(n);                             // 可见 .clk-note + role=status 播报
});
```

- 可见提示 `.clk-note`：`已一并揭开本页其余 N 处封条`，插在**刚揭封的容器之外**（例如该 section 的 `.section-head` 之后），`role="status"`，180ms 淡入、约 4s 后淡出移除；不 fixed、不遮挡、不引入新的 `.seal-*` 命名。
- 播报：`.clk-status`（sr-only）说 `<statusName>已揭封，本页其余 N 处封条也一并开启。`；`.clk-note` 自带 `role=status` 且文本不同，二者不冲突（一个在封条内、一个在封条外，**不要同一句话播两遍**：若 `.clk-note` 存在，封条内 status 改为 `<statusName>已揭封，本卷内容可查看。`）。
- **防递归 / 防重播**：`CryptoLock.unlock(id)` 内部 `emit('unlock', id, hash || '')` 的 `hash` 为空，监听器首行 `if (!hash) return`；`isUnlocked` 幂等；`seen` 去重。`?key=` 直达时 `boot()` 会逐 id emit，去重后只会产生一条提示。
- **焦点不因联动抖动**：联动只移除其他封条 DOM，不改变当前焦点（当前焦点在即将被移除的主封条上，按 §5.4 的 unsealed 规则统一归位一次，不按 N 次）。

### 4.4 多容器同一把锁（`upcoming`）

- `index === 0` 出完整可提交封条（`--band` 或 `--card`，按实测尺寸分级），其余出 `.clk-panel--stub`：无 form、无 input、无 error、无 status，仅印章 + `同上暗号 · 已封存` + 编号后缀（如 `SEC.02 / 02–2`，纯 ASCII 等宽）。
- stub 是**一个按钮**（`type="button"`，非 `<a>`，避免导航语义），可访问名 = `同上暗号 · 已封存，前往第一张可揭封的封条`（后半段 sr-only）。
- 点击 / Enter / Space：`scrollIntoView({block:'center'})` 到主封条 → 主封条 `input.focus({preventScroll:true})` → 主封条的 `.clk-status` 播报 `已定位到第一张可揭封的封条，请输入暗号。`；不动其他封条。
- 机制不变：`remove()` 仍一次性移除全部 panels，`unlockById` 仍全量生效。

---

## 5. 交互流程与状态机

### 5.1 任务流程图

```mermaid
flowchart TD
  A[访客滚动到被封存区块] --> B[看到封条: 卷宗编号 / 卷名 / 软引导 / 揭封栏]
  B --> C{手上有暗号?}
  C -->|没有| D[读「暗号由我另行告知 · 可从站点联系方式找我要」→ 离开或去联系方式]
  C -->|有, 来自链接 ?key=| K[boot 遍历 registry 自动揭封]
  C -->|有, 手输| E[Tab 聚焦输入框 · 填入暗号 · Enter]
  E --> F{输入为空?}
  F -->|是| G[err 先填暗号, 再揭封 · 不核验 · 不抖动 · 焦点留输入框]
  G --> E
  F -->|否| H["data-clk-state=verifying<br/>按钮 核验中… · aria-busy · status 正在核验暗号…"]
  H --> I{命中哈希?}
  I -->|否| J["data-clk-state=rejected<br/>err 短版 · 抖动一次 · aria-invalid · 清空并回焦输入框 · 三次后给出路"]
  J --> E
  I -->|是, 单卷暗号| L[writeFlag 本卷]
  I -->|是, 通册暗号| M[writeFlag 本卷 + 适配层联动揭开本页其余封条]
  L --> N["data-clk-state=unsealed<br/>180ms 揭封动效 · status 已揭封 · 焦点归位 section 标题"]
  M --> N
  N --> O[DOM 移除 · 内容可读 · 本次浏览内保持揭封]
  K --> N
  O --> P[关掉页面/会话结束 → 封条重新出现, 无过期报错文案]
```

### 5.2 四态的用户可见反馈（对齐 Phase 1 §5）

| 状态 | 可见文字变化 | 播报 / ARIA | 焦点 | 动效 |
|---|---|---|---|---|
| `sealed` | 卷宗编号 + 卷名 + lead + `填入暗号` + `揭封查看` + foot | `role=group` / `aria-labelledby` / `aria-describedby`；无 live 播报 | 不自动聚焦、不自动滚动 | 仅首次入场 180ms（reduced-motion 下无） |
| `verifying` | 按钮 `核验中…`，输入框只读态（不清空） | `.clk-form[aria-busy=true]`；`status` = `正在核验暗号…` | 保持在按钮 / 输入框；禁用按钮不丢焦点（禁用当前焦点元素时先把焦点移回 input） | 按钮底边扫动 ≤240ms；reduced-motion 下只变颜色/文字 |
| `rejected` | `.clk-err` 出现（短版），边框 / 章变 danger 色 | `role=alert` 播报错文案；`aria-invalid=true`；**status 不播报错误** | 清空 input → `input.focus()`；`aria-invalid` 在再次输入时清除 | ±4px 抖动一次，240ms；reduced-motion 下取消 |
| `unsealed` | 边框/印章切 ok 色，`.clk-note` 联动提示（若 N>0） | `status` = `<statusName>已揭封，本卷内容可查看。` 或通册版 | 见 §5.4 焦点归位 | 180ms 淡出上移后 `remove()`；reduced-motion 下 0ms 直接移除 |

> **时序建议**：沿用 Phase 1 §5 推荐 A —— `writeFlag` 与 `emit('unlock', id, hash)` 的顺序 / 参数完全不变，只在 `writeFlag` 之后插入 `data-clk-state='unsealed'` 并 `setTimeout(remove + emit, 180ms)`。为保证 `verifying` 状态可感知，可给它 ≥120ms 最短展示时间；reduced-motion 下两个延时都取 0。`?key=` 直达的 `boot()` 不走 `_onSubmit`，无需人为延时。

### 5.3 `aria-live` 分工与播报时机（避免双播 / 吞播）

| 通道 | 只用于 | 时机 | 注意 |
|---|---|---|---|
| `.clk-err[role=alert]` | 空输入、暗号没对上、连续错误的给路句、`?key=` 失败、无 Web Crypto 环境 | 状态进入 `rejected` 的同一帧 | 连续两次相同文案时读屏可能不重播 → 先清空 `textContent` 再写入，或用 §8 的变体文案；不要与 status 说同一句 |
| `.clk-status[role=status][aria-live=polite]` | 核验中、揭封成功、通册联动、stub 导向 | 进入 `verifying` / `unsealed` / stub 点击后 | **必须放在 `[aria-busy="true"]` 子树之外**（`aria-busy` 建议只加在 `.clk-form`），否则部分读屏会吞掉播报 |
| `.clk-note[role=status]` | 通册联动的可见提示 | 联动完成后 | 与封条内 status 文案错开（见 §4.3） |
| `.clk-form[aria-busy]` | 核验进行中 | `verifying` 期间 | `disabled` 按钮不要把当前焦点关掉；必要时先 `input.focus()` 再禁用 |

### 5.4 键盘操作路径（完整）

1. **Tab 进入**：文档顺序即视觉顺序；每个封条内只有「输入框 → 揭封按钮」两个可 Tab 元素（stub 只有一个按钮）。封条不是模态框，**不做焦点陷阱、不阻断滚动**。
2. **Enter**：输入框内 Enter 触发 form submit（原生行为，不另加全局监听）；按钮上 Enter/Space 同理。
3. **Esc（清空并退回）**：清空 input、`aria-invalid` 复位、`err.hidden=true`、状态回 `sealed`；**焦点保持在输入框**，避免焦点丢失；若该封条是从 stub 导向过来的，则把焦点还给那个 stub（记录 `originStub`）。Esc 不关闭封条、不解锁、不改变页面滚动位置。
4. **`rejected` 后**：沿用现有 `_onSubmit` 的 `input.value='' ; input.focus()`，补上 `aria-invalid=true` 与 `status` 静默；焦点不跳到 `.clk-err`（alert 会自动播报）。
5. **`unsealed` 后（高风险）**：封条 DOM 会在 180ms 后移除，若不做处理焦点会掉到 `body`。规则：在 `remove()` **之前**把焦点移到该区块的章节标题（`<h2>`/`.section-head`，临时加 `tabindex="-1"`，`focus({preventScroll:true})` 后再移除 tabindex）；若无标题，移到刚揭示内容中第一个可聚焦元素；两者都无，则给 `.clk-note`（`tabindex="-1"`）。**只归位一次**，联动揭开 N 个封条不重复移动焦点。
6. **stub 导向**：见 §4.4，滚动 + 主封条输入框聚焦 + status 播报一次。

### 5.5 多锁同屏的输入焦点与滚动策略

- 渲染 / `ResizeObserver` 重分级 / 主题切换时**一律不自动聚焦、不自动滚动**（`MutationObserver` 异步挂锁尤其不能抢焦点）。
- 唯一允许的滚动：stub 点击导向（`block:'center'`，`prefers-reduced-motion` 下 `behavior:'instant'`，否则 `smooth`，时长交浏览器，不算封条动效预算）。
- 同屏多个输入框各自独立，不做「输入同步 / 自动填充上一把锁的值」——那会暗示暗号被缓存，也不符合 `sha256` 只在提交时计算的设计。
- Tab 顺序由 DOM 顺序决定，封条是容器内绝对定位子元素；确保 `.clk` 插在容器末尾（现有 `appendChild` 已满足），不要为了视觉把主封条的 DOM 提前。

---

## 6. 关键界面线框要点（不画像素稿，只定文案落位）

**`lg/md` card（左对齐，Phase 1 §4.3 flex 定位）**

```
┌──────────────────────────────────────────────┐ ← 4px 骑缝带 .clk-seam
│ [密] FILE // SEALED              SEC.04 / 01│ ← .clk-head / kicker / file（md 隐藏 file）
│ 专业技能 · 已封存                            │ ← .clk-title[id] 20/17px 900
│ 这卷能力台账暂未公开。暗号由我另行告知，        │ ← .clk-lead[id] 13px/1.75，≤3 行
│ 此页不留线索；想看的话，可从站点联系方式找我要。│
│ 持通册暗号揭封，本页其余封条也会一并开启。      │
│ ┌────────────────────────────┐ ┌──────────┐ │
│ │ 填入暗号                   │ │ 揭封查看  │ │ ← label[for] sr-only
│ └────────────────────────────┘ └──────────┘ │
│ 暗号没对上，再核一下。                         │ ← .clk-err[role=alert]（仅 rejected）
│ 本次浏览内保持揭封，关掉页面会重新封好           │ ← .clk-foot[id] 11px
└──────────────────────────────────────────────┘
  · .clk-status sr-only 在此容器内，但不在 .clk-form 内
```

**`sm` band（≤72px 一行，不换行）**

```
┌──────────────────────────────────────────────────────────────┐
│ [密] SEALED  专业技能  │  暗号          │ 揭封 │           │ ≤72px
└──────────────────────────────────────────────────────────────┘
    ↑ sr-only bandLead + foot 供 aria-describedby，title 供 tooltip
    ↑ .clk-err 绝对定位贴下沿（.clk 内、band 之外），短版「没对上，再核一下」
```

**`xs` band（≤56px）**：`[密] │ 暗号 │ 揭封`，kicker / 编号 / 标题全部 sr-only；clamp 后仍须保证触控高度（见 §7.2 高风险项）。

**`--stub`（`upcoming` 第 2..n 张卡）**

```
┌───────────────────────────────┐
│ [密] 同上暗号 · 已封存  SEC.02 / 02–2 │ ← 整块是一个 button，无 form
└───────────────────────────────┘
```

---

## 7. 响应式与无障碍

### 7.1 断点策略（沿用 Phase 1 §4.4，本文补文案/触控约束）

| 断点 / 条件 | 形态 | 文案策略 | 触控 |
|---|---|---|---|
| `lg` (`W≥640 且 H≥280`) | `--card` | 完整 lead + foot 可见 | 输入 / 按钮 ≥44px 高 |
| `md` (`W≥420 且 H≥200`) | `--card` | lead 可见；foot / 编号 sr-only 但留在 a11y 树 | 同上 |
| `sm` (`W≥260 且 H≥96`) | `--band` ≤72px | bandTitle 4–5 字、bandLead sr-only、placeholder `暗号`、按钮 `揭封` | 输入 / 按钮 ≥44px，不换行 |
| `xs` (其余) | `--band` ≤56px | 标题 sr-only、placeholder `暗号`、按钮 `揭封` | 见 §7.2 降级 |
| `@media (max-width:640px)` | 只影响 `--card` | card 的 `.clk-form` 可换行；band **禁止换行** | 全档 ≥44px 触控目标、≥8px 间距 |

### 7.2 手机端（≤640px）硬约束
- `.clk-input` / `.clk-btn` 视觉高度 **≥44px**，触控目标 ≥44×44，间距 ≥8px；字号不低于 Phase 1 阶梯下限（不为了塞字降到 11px 以下）。
- band 单行不换行：`bandTitle` 用 `text-overflow:ellipsis` 兜底，但**文案本身按 §2.1 预算写短，不允许依赖省略号传达信息**；按钮缩为 `揭封` + sr-only 补充，不用纯图标。
- **冲突点（高风险 H1）**：`xs` ≤56px 高 + padding 8px×2 + 4px 骑缝带，放不下 44px 输入。降级顺序：
  1. `xs` 且 `pointer:coarse` 且 ≤640px → 分级**提升到 `sm`**（≤72px），由 JS `ResizeObserver` 分级逻辑或 CSS 覆写 `--clk-safe` 生效；
  2. 仍为 `xs` 时：`padding` 收到 `4px 6px`、隐藏 `.clk-seam`、输入 44px；
  3. 极端窄容器（`W<260`）允许 `.clk-input` 缩到 40px 但按钮仍 44px，并在验收清单注明这是唯一例外，不得再降。
- 不引入移动端专用文案集；只做格位隐藏与短版占位符切换。

### 7.3 屏幕阅读器语义清单
- `.clk-panel`：`role="group"`、`aria-labelledby="<id>-title"`、`aria-describedby="<id>-lead <id>-foot"`（band 换成 `<id>-band-lead <id>-foot`）；**禁 `role="dialog"` / `aria-modal`**。
- `.clk-title` 带稳定 id；`h3`/`p` 语义由 Phase 3 选定，但 id 必须唯一（多容器用 `-${index}` 后缀）。
- `label.clk-label[for="<id>-input"]`（视觉隐藏），input 的 `aria-label` 现状可移除，避免与 label 重复；input 另设 `aria-describedby`、`aria-invalid`（仅 rejected）、`autocomplete="off"`、`spellcheck="false"`、`enterkeyhint="go"`。
- `aria-busy="true"` 加在 `.clk-form`（**不是 `.clk-panel`**），`verifying` 结束移除。
- `role="alert"` 只给 `.clk-err`；`role="status"` + `aria-live="polite"` 只给 `.clk-status` 与 `.clk-note`；`hidden` 属性权威化沿用全局规则。
- `.clk-cover[aria-hidden="true"]`、`.clk-stamp[aria-hidden="true"]`、`.clk-seam[aria-hidden]` 不变；装饰不进可访问树。
- stub 的可访问名含「前往第一张可揭封的封条」，避免读屏用户只听到「同上暗号 · 已封存」却不知道可按。
- 焦点可见：`:focus-visible` 保留 2px 环（Phase 1 §5），**禁止 `outline:none` 而无替代**；`forced-colors` 下依赖系统色 + 虚线边框。

### 7.4 reduced-motion / forced-colors / 打印
| 环境 | 文案与状态信号如何不丢失 |
|---|---|
| `prefers-reduced-motion: reduce` | 抖动、扫动、入场、揭封位移全取消，`verifying`/`unsealed` 延时取 0；**文字状态照常切换**（`核验中…` / err / status 播报 / `.clk-note` 不变），stub 滚动改 `behavior:'instant'`。所有状态仍由「文字 + 边框」表达 |
| `forced-colors: active` | 颜色差异被系统覆盖 → 状态必须靠文字（`核验中…`、`没对上`、`已揭封`）+ Phase 1 的 dashed/dotted outline；焦点环用系统色，不依赖 box-shadow |
| `@media print` | Phase 1 已规定 `.clk / .clk-cover / .clk-panel { display:none !important }`；**不新增打印态文案、不提示「打印可见内容」**（那等于公开绕过路径），也不改被锁内容的打印规则 |

---

## 8. 错误与边界文案

原则：不出现安全产品腔、不显示次数 / 倒计时 / 锁定、不鼓励反复尝试；每条都给出「下一步做什么」。**纯前端，禁止「网络异常 / 请稍后重试 / 服务器」类文案**（没有网络参与）。

| 场景 | card 文案 | band 短版 | 通道 / 行为 |
|---|---|---|---|
| 空输入 | `先填暗号，再揭封。` | `先填暗号` | `role=alert`；不进 `sha256Hex`、不抖动、不进入 `verifying`；焦点留 input，不设 `aria-invalid`（或设 true 但下次输入立刻清除） |
| 首次暗号没对上 | `暗号没对上，再核一下。` | `没对上，再核一下` | `role=alert` + 抖动一次；清空并回焦 input；`aria-invalid=true` |
| 连续错误（同 panel 第 3 次起） | `还是没对上；要不先找我拿暗号，不用反复试。` | `先找我拿暗号` | `role=alert`；文案变体顺带解决「读屏不重播相同文本」；**不做限流、不加计数、不禁用按钮** |
| `?key=` 直达失败 | `链接里的暗号没对上，封条还封着；拿到暗号后可以在这里揭封。` | `链接暗号没对上` | 一次性 `role=status`（不是 alert）：不是用户输错，不抖动、不抢焦点、不回显参数值；`stripUrlKey()` 行为保持不变。显示在第一张封条旁的 `.clk-note`，约 4s 淡出 |
| `?key=` 直达成功 | 无错误文案；可选 status `已从链接揭封` | 同 | 由 `boot()` 现有逻辑处理，联动去重见 §4.3 |
| 会话结束 / 关掉页面再来 | 无「会话过期 / 已退出」提示；封条按原样重新出现 | 同 | 事前由 `foot` 说明（`本次浏览内保持揭封，关掉页面会重新封好`），事后不追加任何报错语气文案 |
| 无 Web Crypto（`crypto.subtle` 不可用） | `这个浏览器暂时没法核验，换个新版浏览器再来看这卷吧。` | `换个浏览器再试` | 现核心 `sha256Hex` 会退化成「返回明文字符串」，而注册表里存的是 SHA-256 哈希 → **所有暗号必然对不上**，用户会陷入无限「没对上」。必须在 boot / 分级时探测 `window.crypto && window.crypto.subtle`，缺失时禁用该封条表单、显示本条文案（`role=status`，非 alert），不做假校验。注意 `file://` / 非安全上下文也会缺 `subtle`，本地测试请用 `127.0.0.1` |
| 校验 Promise 异常 / 环境异常 | `核验没能完成，刷新一下页面再试。` | `刷新后再试` | `role=alert`；保持 `sealed`，不清空输入（避免用户重输），按钮恢复可用 |
| 内容异步渲染（MutationObserver） | 无「加载中」文案 | 同 | 封条出现后再入场动画，避免闪现加载态 |

---

## 9. 高风险交互与降级方案（汇总给 Phase 3）

| ID | 风险 | 降级方案 |
|---|---|---|
| H1 | `xs` ≤56px 放不下 44px 触控目标 | §7.2 三级降级（升 `sm` → 收 padding / 隐骑缝带 → 输入 40px 例外） |
| H2 | `unsealed` 移除 DOM 导致焦点掉 `body` | §5.4 焦点归位到 section 标题一次；联动不重复移动 |
| H3 | `aria-busy` 吞掉 live 播报 | `aria-busy` 只加 `.clk-form`；`.clk-status` 放在 form 之外、panel 之内 |
| H4 | 联动事件递归 / 重复提示 | `if (!hash) return` + `GLOBAL_KEYS` 判定 + `isUnlocked` 幂等 + `seen` 去重；`?key=` 路径同样适用 |
| H5 | band 隐藏 lead/foot 后引导信息丢失 | 两套文本同存 DOM、CSS 切换；sr-only `bandLead`/`foot` 接 `aria-describedby`；`title` 给指针用户；禁用 `display:none` 于被引用元素 |
| H6 | `.clk-err` 撑高 band | 绝对定位贴下沿、短版 ≤9 字、不换行、不进 flex 流；读屏仍由 `role=alert` 播报 |
| H7 | 无 `crypto.subtle` 时所有暗号必然失败 | 探测后禁用表单 + 明确文案，不做假校验（§8） |
| H8 | `ResizeObserver` 重分级时丢状态 / 抢焦点 | 只改 `data-clk-size` 与 CSS，不重建 DOM、不改 `data-clk-state`、不聚焦；card/band 文案都在 DOM 里 |
| H9 | 连续相同错误文案读屏不重播 | §8 变体文案 + 写入前清空 `textContent` |
| H10 | 单卷暗号用户看到「其余封条一并开启」却没发生 | 联动句一律条件式「持通册暗号揭封…」；`foot` 同样带「通册暗号可」前缀 |

---

## 10. Phase 3 落地清单

### 10.1 放进 `js/skills-lock.js` / `js/resume-lock.js` 的 LOCKS 配置（业务文案）

新增字段均为**可选、纯字符串**，`normalizeLock` 以 `String(raw.xxx || DEFAULT)` 方式补默认，不删除 / 不改现有字段（`id / title / lead / foot / localKeys / storage / findBox / onUnlock`），因此与 `ready()` 和 `register()` 两条入口完全兼容。

| 字段 | 用途 | 来源 | 缺省 |
|---|---|---|---|
| `kicker` | card 的 ASCII 状态行 | §3.1 | `FILE // SEALED` |
| `bandKicker` | band 的 ASCII 状态行 | §3.1 | `SEALED` |
| `file` | 卷宗编号（纯 ASCII） | §3.2 六行 | 由 `id` 派生 |
| `bandTitle` | sm 可见 / xs sr-only 的短卷名；也用于 `label` 模板与 `statusName` 缺省 | §3.3 | `title` 去掉「 · 已封存」 |
| `bandLead` | sr-only + `title` 的 ≤24 字摘要 | §3.3 | §3.1 通用短版 |
| `placeholder` / `bandPlaceholder` | 输入提示 | §3.1 | `填入暗号` / `暗号` |
| `statusName` | 状态播报里的卷名 | §3.2 | `bandTitle` |
| `stubText` | 多容器副封条文案 | §3.1 | `同上暗号 · 已封存` |
| `foot` | 覆盖核心按 storage 生成的默认 foot | §3.1 | 核心默认（session/local 二选一） |

> `title` / `lead` 沿用现有字段，**只换文案不换字段名**（`skills-lock.js` 4 处、`resume-lock.js` 2 处，共 6 处）。`localKeys` / `GLOBAL_KEYS` / `findBox` 一行不动。
> `exp-latest` 两页复用同一套文案（仅 `file` 按页不同），改文案时两处同步。

**验收标准**
- [ ] 6 把锁的 `kicker/file/title/lead/bandTitle/bandLead/foot/statusName` 与 §3.2 / §3.3 逐字一致；`exp-latest` 两页文案一致。
- [ ] 全库 grep 不到任何明文口令、`GLOBAL_KEYS`/`localKeys`/`SHA-256`/「哈希」等实现词出现在界面文案里。
- [ ] `register()` 动态追加一把只带 `id/title` 的最小锁，仍能正常渲染出全部默认文案（证明 normalizeLock 兼容）。

### 10.2 作为 `crypto-lock.js` 默认值的文案（核心层）

`buildPanel()` 现在把以下字符串硬编码在 `innerHTML` 里：`SECURE · LOCKED` / `请输入暗号` / `解锁` / `暗号不对，再试试。` / foot 默认句。Phase 3 应把它们抽成 `DEFAULTS` 常量，由 `normalizeLock` 补齐后 `buildPanel` 只读 `lockDef.*`：

- 全局默认：`kicker` / `bandKicker` / 印章字「密」/ `placeholder` / `bandPlaceholder` / `btnLabel` / `verifyingLabel` / `bandBtnLabel` / `stubText` / sr-only `label` 模板。
- 错误文案表（§8）：`errEmpty` / `errReject` / `errRejectShort` / `errRepeated` / `errRepeatedShort` / `errUrlFail` / `errUrlFailShort` / `errNoSubtle` / `errNoSubtleShort` / `errException`。
- 状态播报表（§5.3）：`statusVerifying` / `statusUnsealed` / `statusUnsealedGlobal` / `statusStub` / `noteLinked`。
- `foot` 按 `lockDef.storage` 生成两版（§3.1），`lockDef.foot` 显式覆盖优先。
- `label.clk-label[for]`、`.clk-status`、`.clk-band-lead` 的 sr-only 结构与 id 生成规则（`<id>-title` / `-lead` / `-band-lead` / `-foot` / `-input`，多容器加 `-${index}` 后缀）。

**验收标准**
- [ ] `buildPanel()` 的 `innerHTML` 中不再出现任何中文硬编码文案（除 DEFAULTS 常量外）。
- [ ] `emit('unlock', id, hash)` 的参数、`writeFlag` 时机与 `?key=` 直达逻辑与改动前一致；`unsealed` 延时只在 reduced-motion 下为 0。
- [ ] 空输入不进入 `sha256Hex`；`rejected` 保留现有 `input.value='' ; input.focus()` 并补 `aria-invalid`。
- [ ] 版本号 bump 覆盖 Phase 1 §8.5 的 8 处 `?v=`。

### 10.3 由 CSS 视觉隐藏 / 定位的格位（`css/crypto-lock.css`）

| 格位 | 处理方式 |
|---|---|
| `.clk-label`、`.clk-status`、`.clk-band-lead`、`xs` 的 `.clk-title`、band 按钮的 sr-only 补充 | sr-only clip 模式（`position:absolute;width:1px;height:1px;clip-path:inset(50%);overflow:hidden;white-space:nowrap`），**不用 `display:none`**（被 aria 引用） |
| md 的 `.clk-file` / `.clk-foot`、sm/xs 的 `.clk-lead` / `.clk-file` / `.clk-foot` | 同 sr-only clip 隐藏，保留在 a11y 树，供 `aria-describedby` |
| card 与 band 两套文案 | 由 `[data-clk-size]` 属性选择器切换显隐，二者始终同存 DOM |
| `.clk-err` 隐藏时 | `[hidden]`（沿用 `style.css:51` 全局规则）；band 下用 `position:absolute` 贴下沿、不撑高 |
| `@media (max-width:640px)` | 仅 `--card` 的 `.clk-form` 允许换行；`--band` 不换行；全档触控 ≥44px |
| `@media print` | `.clk` / `.clk-cover` / `.clk-panel` 隐藏，不改被锁内容，无打印态文案 |

**验收标准**
- [ ] 用 DevTools 手动给 `.clk` 写四个 `data-clk-size`，两套文案始终都在 DOM 中，`aria-labelledby` / `aria-describedby` 的指向元素在 a11y 树里可见。
- [ ] `xs` 高度 ≤56px、`sm` ≤72px 且 `.clk-err` 出现时高度不变。
- [ ] `prefers-reduced-motion` / `forced-colors` 下四态文字仍在；打印预览封条消失且无新增提示文字。

### 10.4 由适配层新增的联动（不改核心库）

`js/skills-lock.js` 与 `js/resume-lock.js` 各加一段 `crypto-lock:unlock` 监听（§4.3 伪码）+ `.clk-note` 的插入 / 移除；`js/crypto-lock.js` 不引入任何联动逻辑。

**验收标准**
- [ ] 通册暗号：只揭一次封，本页其余封条全部消失，出现且仅出现一条 `.clk-note`；读屏播报一次通册 status。
- [ ] 单卷暗号：只揭对应一卷，无 `.clk-note`、无其余封条变化。
- [ ] `?key=` 全局直达 / 局部直达 / 错误 key 三条路径下，去重与 `?key=` 失败提示均正确，不出现递归或重复提示。
- [ ] `upcoming` 多卡只有 1 个可提交表单；点 stub → 滚动 + 主封条输入框聚焦 + 一次 status 播报。
- [ ] 焦点在揭封后归位到 section 标题一次，`document.activeElement !== body`。
- [ ] 键盘全流程（Tab → 输入 → Enter → 错误回焦 → Esc 清空 → 再 Enter 成功）在 index 与 resume 两页各走一遍；读屏（VoiceOver/NVDA 任一）不报「对话框」。
- [ ] 四主题 × 四类容器下所有文案不截断、不换行溢出（band 不依赖 ellipsis 传达信息）。

---

> **与 Phase 1 的两个协调点**（不推翻规范，仅补语义）：
> ① Phase 1 §7 建议 `aria-busy` 与 `data-clk-state` 都落在 `.clk-panel`；本文建议 `aria-busy` 只落在 `.clk-form`，以免吞掉 `.clk-status` 的 polite 播报（H3）。`data-clk-state` 仍在 `.clk-panel`。
> ② Phase 1 §5 提到 `.clk-err` 可用 `title` / `aria-live` 呈现；本文明确 `role="alert"` 是唯一错误播报通道，band 下用绝对定位 + 短版文案承载可见文本（H6），不用 `title` 替代。
