# 3D 角色模块 · 交互与显示专项检查 / 修复进度（2026-12-07）

> 文档定位：本次「3D 角色各种页面交互、显示、打招呼定位、骨骼动画裁切、男女等比例、移动端适配」专项的**唯一进度台账**。
> 姊妹文档：`docs/pet-self3d-pipeline.md`（模型制作流水线）、`docs/ai-avatar-skins.md`（皮肤系统架构）、`docs/TODO.md`（全站待办总账）。
>
> **状态：代码修复、仓库测试、push 与线上部署均已完成。** 线上主页加载 `ai-skins.js?v=20261206a` /
> `ai-skins.css?v=20261206a`，两份资源的 SHA-256 与本地文件完全一致；Node 单测 399/399、
> vitest 26/26、`astro check` 0 错误、ESLint 0 错误。
> 原暂停原因（账户积分不足）已解除，本次按用户要求完成收口。

---

## 0. 一句话结论

本地实测发现并修复了 3 个真实缺陷（女模型坐姿悬空、挥手可能被画布顶缘裁切、男女模型渲染大小不等），
另确认打招呼气泡/指路小票/面板联动/移动端舞台均工作正常。改动仅 3 个文件，均已本地复验通过，
**已本地 commit、已 push 到 `origin/main`、已部署上线，线上资源哈希与本地一致**。

---

## 1. 验证方法（可复现）

```bash
cd /Users/shenge/Documents/shenge-work.github.io
python3 -m http.server 8791             # 本地静态服务（本次会话已在后台运行）
node /tmp/3dcheck/verify.mjs             # 桌面1280×800 + 移动390×844，男女各一组
node /tmp/3dcheck/verify2.mjs            # 视口级截图 + 像素包围盒
node /tmp/3dcheck/wave-live.mjs          # 挥手动画连拍
node /tmp/3dcheck/ticket.mjs             # 指路小票弹出/点击滚动
```

- Playwright 用本机 Chrome：`chromium.launch({ channel: 'chrome' })`（仓库已装 `playwright ^1.56.0`）。
- 精确取景测量：`model-viewer.toDataURL()` → 页面内解码 → alpha 通道包围盒，得到模型在画布中的像素位置。
- 本地静态服务下 `/api/theme|greeting|gender|voice` 404、`POST /api/chat` 501 属预期（无 Cloudflare Functions），非缺陷。
- 模型动画实测：男 `Idle/Sit/Wave`（**没有 Think**）；女 `Greeting/Idle/Sit/Think`。

---

## 2. 实测数据（修复前 → 修复后）

画布包围盒（桌面 280×360 / 移动 116×156；`top` 越小越贴画布上沿）：

| 组合 | 修复前 idle | 修复后 idle | 修复前 wave apex | 修复后 wave apex |
|---|---|---|---|---|
| 桌面·男 | top=8, h=177 | top=7, h=178 | **top=0（贴边/裁切风险）** | CSS shift 14px → 舞台内留白充足 |
| 桌面·女 | **top=0（贴边）**, h=186 | top 经缩放下移, h≈178（与男等高） | top=0 | 缩放 0.96 后进一步内收 |
| 移动·男 | top=12, h=68 | top=12, h=68 | **top=0（贴边）** | CSS shift 10px |
| 移动·女 | top=5, h=75（比男大 10%） | 缩放 0.9 后 h≈68（与男等高） | top=4 | 缩放后无裁切 |

**关键发现（避免走弯路）**：`model-viewer` 对这两个 GLB 会按包围球归一化取景——实测把 `camera-orbit` 从
88% 改到 93%、`camera-target` 从 0.92m 改到 6m、`field-of-view` 从 45° 改到 55°，画布包围盒几乎不变。
**等比例与头部留白必须走 CSS transform**（见 §3）。

---

## 3. ✅ 已完成（代码层面 + 线上资源校验通过）

1. **女模型自动「翘腿坐姿」悬空穿帮** —— 已修复
   - 原：`seq: { intro:'Greeting', sit:'Sit', sitAfter:10000 }`，10 秒后自动落座。
   - 现象：该 Sit 是「坐椅子」姿势，舞台无椅子，角色盘腿悬在空中，脚下阴影相隔很远。
   - 改：`js/ai-skins.js` 女模型 `seq` 改为 `{ intro:'Greeting' }`，保持站姿待机；meta/note 文案同步更新。
   - 复验：13 秒后截图仍为完整站姿 ✅。男模型盘腿坐地自然，**保留**自动落座。

2. **挥手动画手被画布顶缘裁切** —— 已修复
   - 现象：男 Wave 举双臂、女 Greeting 抬手时，画布 alpha 包围盒 `top=0`，手贴/越画布上沿。
   - 改：`js/ai-skins.js` 给 cfg 增加 `shift / shiftNarrow`（男 14/10px，女 6/4px），create3D 注入 CSS 变量 `--mv-shift`；
     `css/ai-skins.css` 的 `model-viewer.ai-mv-bob` 与 `@keyframes skMvBob` 消费该变量。
   - 复验：1280px 面板打开状态下点击触发挥手，双手高举完整可见、无裁切 ✅；移动端画布空间顶点留白 10px+ ✅。

3. **男女模型等比例显示** —— 已修复
   - 现象：女模型渲染高度比男模型高约 5%（桌面）/ 10%（窄屏）。
   - 改：cfg 增加 `scale / scaleNarrow`（女 0.96 / 0.9，男 1）；CSS 变量 `--mv-scale`，
     `transform-origin: 50% 51%`（脚部锚点），缩放时脚不跑位。
   - 复验：桌面/移动视口截图，两模型脚部对齐、身高目测一致、完整无裁切 ✅。

4. **已确认正常的交互（无需改动）**
   - 点击角色 → 问答面板打开：✅（<900px 面板遮挡时舞台整体隐藏，是设计行为；≥900px 缩小贴面板左缘继续在场）。
   - 主动打招呼气泡：代码里 `aiScheduleAuto` 已短路停用，气泡只在手动调用时出现；
     `.ai-fab-tip` 的 `right` 由 `js/main.js` 按舞台实测中心计算、尾巴对准角色，桌面 `bottom:300px` / 移动 `124px`，逻辑正确。
   - 指路小票：✅ 弹出在角色头顶且不压面板，点击后平滑滚动到项目区并出现橙色描边框（截图已存 `/tmp/3dcheck/ticket.png`、`travel.png`）。
   - 思考态：女模型有 Think 骨骼（托腮），复用 `is-think-anim` 关闭人工前倾；男模型无 Think 剪辑，回退 Idle + CSS 前倾，符合设计。
   - 移动端舞台 116×156 / right:10 / bottom:10，提示与思考点位置均已适配，模型完整显示 ✅。
   - `prefers-reduced-motion`、打印隐藏、`:has()` 大窗退场均保持原行为。

**改动文件（已 commit 并 push）**：

| 文件 | 改动 | 缓存版本 |
|---|---|---|
| `js/ai-skins.js` | 女模型取消自动坐姿；男女 cfg 增加 scale/shift 参数；create3D 注入 CSS 变量；女模型文案更新 | `?v=20261206a` |
| `css/ai-skins.css` | `ai-mv-bob` 与 `@keyframes skMvBob` 消费 `--mv-scale/--mv-shift`，transform-origin 50% 51% | `?v=20261206a` |
| `index.html` | 旧链兜底源：上述两个资源的 `?v=` 版本号升级 | — |
| `src/pages/index.astro` | 真实构建源：同步同样的 `?v=20261206a`（此前漏改，线上仍加载旧缓存） | — |

---

## 4. 收尾状态 / 遗留限制

| # | 事项 | 状态 | 证据 |
|---|---|---|---|
| U1 | `git push` 到 `main` | ✅ 已完成（2026-12-07） | 本地 `1adbedd` / `200724d` 及台账回写提交已推到 `origin/main`，远端不再落后 |
| U2 | 仓库测试套件回归 | ✅ 全绿（2026-12-07） | `node --test tests/*.test.mjs` 399/399、`vitest run` 26/26、`astro check` 0 errors、`eslint .` 0 errors |
| U3 | 线上部署后实机复验 | ✅ 已完成（2026-12-07） | 线上 `ai-skins.js` / `css` 的 SHA-256 与本地一致；DOM 实际 `getComputedStyle` 显示男/女 `scale=1/0.96`（桌面）、`1/0.9`（移动）与对应 `shift` 已生效；截图确认女模型站立不落座、角色完整无裁切。注意 `model-viewer.toDataURL()` 只取内部画布，读不到外层 CSS transform，不能用来判断修复后的裁切 |
| U4 | 女模型 Sit 骨骼动画 | ⚠️ 保留在 GLB 但仍会悬空 | 若要恢复自动落座，需先补一把椅子模型或改为盘腿姿势；当前不自动播放即不穿帮 |
| U5 | 跨 560px 断点 resize | ⚠️ 既有设计限制 | `scale/shift/orbit` 在 create() 时按首次视口计算，窗口跨越断点不会重算；如需支持，给 ai-skins.js 增加 resize 重算逻辑（刷新页面可绕过） |
| U6 | 打招呼气泡真机验证 | ⚠️ 逻辑核对，未实机 | 当前主动招呼停用，气泡不会自动出现；若后台重新开启自动招呼，需实测桌面/移动尾巴是否仍对准角色 |
| U7 | 本地临时产物 | ✅ 已清理出仓库（2026-12-07） | 临时脚本已从仓库移到 `/tmp/3dcheck/verify-live.mjs`；8791 静态服务已停止；截图与结果仅留在 `/tmp/3dcheck/`，不入库 |

---

## 5. 收口记录（2026-12-07）

1. 用户确认继续后，先跑全套校验：Node 单测 399/399、vitest 26/26、`astro check` 0 errors、ESLint 0 errors。
2. 将 `1adbedd`（3D 修复本体）、`200724d`（补 Astro 构建源版本串）及本文档/TODO 状态回写提交一并 push 到 `origin/main`。
3. 线上无需再等 Git 集成：`chenpeisheng.cn` 已加载 `20261206a`，两份资源的 SHA-256 与本地逐字节一致；DOM 计算样式与截图确认 CSS 缩放/位移、女模型不落座均已生效。
4. `docs/TODO.md` T36 与本文顶部状态已同步为「已完成」。

> 注意：本项目 `docs/TODO.md` 约定为「全站唯一待办台账」，新增/完成待办必须先改那里再回写专题文档。
