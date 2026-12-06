# 3D 角色模块 · 交互与显示专项检查 / 修复进度（2026-12-07）

> 文档定位：本次「3D 角色各种页面交互、显示、打招呼定位、骨骼动画裁切、男女等比例、移动端适配」专项的**唯一进度台账**。
> 姊妹文档：`docs/pet-self3d-pipeline.md`（模型制作流水线）、`docs/ai-avatar-skins.md`（皮肤系统架构）、`docs/TODO.md`（全站待办总账）。
>
> **状态：代码层面修复已完成并通过本地自动化验证；已在本地 `main` 提交（未 push）、尚未部署线上、尚未跑仓库测试套件。**
> 暂停原因：账户积分不足，待后续有积分时按 §5 接手。

---

## 0. 一句话结论

本地实测发现并修复了 3 个真实缺陷（女模型坐姿悬空、挥手可能被画布顶缘裁切、男女模型渲染大小不等），
另确认打招呼气泡/指路小票/面板联动/移动端舞台均工作正常。改动仅 3 个文件，均已本地复验通过，
**已本地 commit、未 push、未部署**。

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

## 3. ✅ 已完成（代码层面，本地验证通过）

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

**改动文件（已本地 commit，未 push）**：

| 文件 | 改动 | 缓存版本 |
|---|---|---|
| `js/ai-skins.js` | 女模型取消自动坐姿；男女 cfg 增加 scale/shift 参数；create3D 注入 CSS 变量；女模型文案更新 | `?v=20261206a` |
| `css/ai-skins.css` | `ai-mv-bob` 与 `@keyframes skMvBob` 消费 `--mv-scale/--mv-shift`，transform-origin 50% 51% | `?v=20261206a` |
| `index.html` | 上述两个资源的 `?v=` 版本号升级 | — |

---

## 4. ⏳ 未完成 / 待接手

| # | 事项 | 状态 | 验收标准 |
|---|---|---|---|
| U1 | `git push` 到 `main` | ⚠️ 本地 commit 已完成，**未 push** | 远端 `main` 含本次提交；用户明确要求「暂不 push」 |
| U2 | 仓库测试套件回归 | ❌ 未跑 | `pnpm test` 或 `npx vitest run` 全绿，重点看涉及 `index.html` 资源版本与 skins 的用例 |
| U3 | 线上部署后实机复验 | ❌ 未做 | `pages.dev` 与 `github.io` 均加载新版本（版本号 `20261206a`），男女模型等项目高、挥手无裁切、女模型不落座 |
| U4 | 女模型 Sit 骨骼动画 | ⚠️ 保留在 GLB 但仍会悬空 | 若要恢复自动落座，需先补一把椅子模型或改为盘腿姿势；当前不自动播放即不穿帮 |
| U5 | 跨 560px 断点 resize | ⚠️ 既有设计限制 | `scale/shift/orbit` 在 create() 时按首次视口计算，窗口跨越断点不会重算；如需支持，给 ai-skins.js 增加 resize 重算逻辑（刷新页面可绕过） |
| U6 | 打招呼气泡真机验证 | ⚠️ 逻辑核对，未实机 | 当前主动招呼停用，气泡不会自动出现；若后台重新开启自动招呼，需实测桌面/移动尾巴是否仍对准角色 |
| U7 | 本地临时产物 | ⚠️ 待清理 | 本地静态服务 8791 仍在后台运行；验证脚本/截图在 `/tmp/3dcheck/`（不入库，可随时删） |

---

## 5. 接手步骤（有积分后按顺序做）

1. 确认本地提交在：`git -C /Users/shenge/Documents/shenge-work.github.io log -1 --oneline`（应见 `fix(3d): ...`）；`git status --short` 应干净。
2. `cd /Users/shenge/Documents/shenge-work.github.io && npx vitest run`（或 `pnpm test`）。
3. 若测试通过：`git -C /Users/shenge/Documents/shenge-work.github.io push`（用户要求暂不 push，需其确认后再执行）。
4. 等 Cloudflare Pages 自动构建成功后，线上打开 `?gender=male` 与 `?gender=female` 各一次，核对 §3 的三项修复。
5. 全部通过后，更新 `docs/TODO.md` 的 T36 状态为「已完成（日期）」，并同步本文件顶部状态行。

> 注意：本项目 `docs/TODO.md` 约定为「全站唯一待办台账」，新增/完成待办必须先改那里再回写专题文档。
