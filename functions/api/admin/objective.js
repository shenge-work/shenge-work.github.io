/* /api/admin/objective —— 求职意向板块显示开关（后台可改）
   ──────────────────────────────────────────────────────────────
   GET  当前开关（admin_config.key = 'objective'），未配置默认 false（隐藏）
   POST { visible: boolean } 设置 true = 显示，false = 隐藏
   ────────────────────────────────────────────────────────────── */
import { assertCsrf, json, fail, requireAdmin } from '../../lib/admin-auth.js';

export async function onRequestGet({ request, env }) {
  const deny = await requireAdmin(request, env);
  if (deny) return deny;
  try {
    const row = await env.DB.prepare("SELECT value, updated_at FROM admin_config WHERE key = 'objective'").first();
    let saved = {};
    try { saved = row ? JSON.parse(row.value) : {}; } catch (e) { saved = {}; }
    return json({
      ok: true,
      visible: saved && saved.visible === true,
      updated_at: row ? row.updated_at : 0,
    });
  } catch (e) {
    return json({ ok: false, error: 'db_error' }, 500);
  }
}

export async function onRequestPost({ request, env }) {
  const deny = await requireAdmin(request, env);
  if (deny) return deny;
  const csrf = assertCsrf(request);
  if (csrf) return csrf;
  let body = {};
  try { body = await request.json(); } catch (e) { return fail('bad_json', '请求体不是 JSON'); }
  if (typeof body.visible !== 'boolean') return fail('bad_visible', 'visible 必须是布尔值');
  const visible = body.visible;
  try {
    await env.DB.prepare(
      `INSERT INTO admin_config (key, value, updated_at) VALUES ('objective', ?, ?)
       ON CONFLICT (key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`
    ).bind(JSON.stringify({ visible }), Date.now()).run();
    return json({ ok: true, visible });
  } catch (e) {
    return json({ ok: false, error: 'db_error' }, 500);
  }
}
