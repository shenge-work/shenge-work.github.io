/* GET /api/awards —— 获奖证书板块显示开关（公开只读，默认关闭）
   ──────────────────────────────────────────────────────────────
   后台在 admin_config 里写 { visible: true | false }（key = 'awards'）。
   缺省 / 脏数据 / 读失败一律回 false：主页「获奖证书」板块默认不显示。
   与 /api/objective、/api/theme、/api/gender 同构：跨域可读
   （github.io 主站 → pages.dev 函数），缓存 60s：低频配置。
   ────────────────────────────────────────────────────────────── */
export async function onRequestGet({ env }) {
  const headers = {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'public, max-age=60',
    'Access-Control-Allow-Origin': '*',
  };
  try {
    if (!env.DB) return new Response(JSON.stringify({ ok: false, visible: false }), { headers });
    const row = await env.DB.prepare("SELECT value FROM admin_config WHERE key = 'awards'").first();
    const saved = row ? JSON.parse(row.value) : null;
    const visible = !!(saved && saved.visible === true);
    return new Response(JSON.stringify({ ok: true, visible }), { headers });
  } catch (e) {
    /* 配置表不存在 / 读失败都回退"默认隐藏"，不影响访问 */
    return new Response(JSON.stringify({ ok: false, visible: false }), { headers });
  }
}
