/* 直接调用 Pages handlers，不接外部模型、数据库或真实访客。 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { onRequestPost as chat } from '../functions/api/chat.js';
import { onRequestPost as jd } from '../functions/api/jd.js';
import { onRequestGet as kb } from '../functions/api/kb.js';

const origin = 'https://chenpeisheng.cn';
const post = (handler, data) => handler({ env: {}, request: new Request(origin, {
  method: 'POST', headers: { Origin: origin }, body: JSON.stringify(data),
}) });
const get = (suffix) => kb({ env: {}, request: new Request(`${origin}/api/kb?q=Agent${suffix}`) });

async function invalid(res) {
  assert.equal(res.status, 400);
  assert.equal((await res.json()).ok, false);
}

test('JD 与 Chat：JSON null、非对象、非文本字段返回 400，不触发检索', async () => {
  for (const body of [null, false, [], 1, '问题', { mode: 'jd', jd: ['不是字符串'.repeat(8)] }]) {
    await invalid(await post(jd, body));
    const res = await post(chat, body);
    assert.equal(res.headers.get('Access-Control-Allow-Origin'), origin);
    await invalid(res);
  }
  await invalid(await post(chat, { q: { text: 'Agent' } }));
  assert.equal((await post(chat, { question: '项目经验' })).status, 200);
});

test('KB / Chat：缺省与上下界有效；无效 top 不再伪装成没有命中', async () => {
  for (const v of ['', '-1', '0', '1.5', 'NaN', 'Infinity', '11', '0x2', '1e2']) {
    await invalid(await get('&top=' + v));
    await invalid(await post(chat, { q: 'Agent', top: v }));
  }
  for (const v of [7, null, true, [1], {}]) await invalid(await post(chat, { q: 'Agent', top: v }));
  for (const v of [1, '6']) assert.equal((await post(chat, { q: 'Agent', top: v })).status, 200);
  for (const suffix of ['', '&top=1', '&top=10']) {
    const r = await get(suffix);
    assert.equal(r.status, 200);
    assert.equal((await r.json()).empty, true);
  }
});
