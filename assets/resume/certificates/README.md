# 自动投递 · 附加材料目录

简历页「自动投递」弹窗里共有 **8 个附加材料槽位**，全部默认加锁：
浏览器里没拿到本人批准的授权记录时，勾选框一律禁用；即使有人绕过前端直接调
`/api/deliver`，服务端也会返回 403 `materials_locked`。申请入口与展示位
（公司档案 / 学历核验）共用同一套 `/api/verify-access` 审批链路，
资源是 `resume-material:delivery`，**一次申请批量覆盖全部 8 项**。
详见 [`docs/resume-delivery.md`](../../docs/resume-delivery.md)。

| 槽位 key | 勾选框 | 邮件里的默认显示名 | 文件来源 |
|---|---|---|---|
| `idCard` | 身份证复印件 | 身份证复印件.pdf | 本目录 `id-card.pdf` |
| `diploma` | 学历证书 | 学历证书.pdf | 本目录 `diploma.pdf` |
| `degree` | 学位证书 | 学位证书.pdf | 本目录 `degree.pdf` |
| `other` | 其他资质证书 | 其他相关资质证书.pdf | 本目录 `other-qualifications.pdf` |
| `leavingComein` | 离职证明 · 进门财经 | 离职证明_进门财经.jpg | **私有 KV** `secure-asset:leaving-comein` |
| `leavingZhishu` | 离职证明 · 指数引力 | 离职证明_指数引力.jpg | **私有 KV** `secure-asset:leaving-zhishu` |
| `leavingFanggeek` | 离职证明 · 房极客 | 离职证明_房极客.jpg | **私有 KV** `secure-asset:leaving-fanggeek` |
| `leavingChowsang` | 离职证明 · 周生生 | 离职证明_周生生.jpg | 尚未归档 · 永远禁用并标注「待补充」 |

## 现状

- 前 4 个证件 PDF **尚未提供**：勾选后后端取文件 404 → 跳过附件，邮件正文标注
  「文件待补充，本次未随信附上」。把对应 PDF 按上表文件名放进本目录即可启用，
  无需改代码。
- 4 家离职证明是原件扫描件，含个人身份信息，**不进公开仓库**：
  服务端经 `functions/lib/secure-assets.js` 的 `readAsset()` 从私有 KV / COS 读取，
  前端永远拿不到存储地址。已归档 3 家，周生生整理中。
- 默认只勾选**最近一家（进门财经）**，其余可按需勾选多家；获批后可在弹窗内
  重命名、用 ↑ ↓ 调整发送顺序、打包成一个 ZIP。

## 如何启用证件 PDF

- 后端 `functions/api/deliver.js` 用 `fetch(new URL(path, request.url))` 读取本站静态资源，
  证书目录受中间件保护，服务端读取时会带 `X-Cert-Token` 签名头；
- 文件名 / 路径 / 扩展名映射在 `functions/lib/deliver-content.js` 的 `CERT_SLOTS`；
- 单附件上限 12MB（代码常量 `MAX_ATTACH_BYTES`），Resend 全封上限 40MB；
- 建议证件里敏感信息自行打码。任何附加材料都只有在本人邮件批准后的 24 小时内、
  且来自申请时的同一台设备，才允许随信投递。

PDF 简历附件（`assets/resume/chen-peisheng-resume-2026.pdf`）由
`node scripts/render_print_previews.mjs` 自动生成，勿手改。
