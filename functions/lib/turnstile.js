/* Cloudflare Turnstile 服务端校验（留言墙 / 号码揭示 / PDF 下载共用）
   ──────────────────────────────────────────────────────────────
   返回 'ok' | 'unconfigured' | 'missing' | 'failed'：
     · unconfigured —— 没配 TURNSTILE_SECRET，调用方决定 fail-open 还是 fail-closed
     · missing      —— 前端没送 token
     · failed       —— 校验不通过 / 网络异常
   抽成公共库是为了让各处口径一致，避免各写一份、松紧不一。 */

export async function verifyTurnstile(env, token, ip) {
  const secret = env && env.TURNSTILE_SECRET;
  if (!secret) return 'unconfigured';
  if (!token) return 'missing';
  try {
    const form = new FormData();
    form.append('secret', secret);
    form.append('response', String(token).slice(0, 2048));
    if (ip && ip !== 'unknown') form.append('remoteip', ip);
    const r = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      body: form,
    });
    const d = await r.json();
    return d && d.success ? 'ok' : 'failed';
  } catch (e) {
    return 'failed';
  }
}
