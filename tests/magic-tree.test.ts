import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkWish, localStore, supabaseStore, MAX_WISH } from '../src/magic-tree/store.ts';
import { ORNAMENT_H, ORNAMENT_W, PER_PAGE, STRING_TOP, pageCount, pageItems, pageOfIndex, slotFor } from '../src/magic-tree/layout.ts';

test('checkWish: 빈 값, 긴 값, 개인정보를 막고 공백을 정리한다', () => {
  assert.deepEqual(checkWish('   '), { ok: false, problem: 'empty' });
  assert.deepEqual(checkWish('가'.repeat(MAX_WISH + 1)), { ok: false, problem: 'too-long' });
  assert.deepEqual(checkWish('가'.repeat(MAX_WISH)), { ok: true, text: '가'.repeat(MAX_WISH) });
  assert.deepEqual(checkWish('연락 주세요 010-1234-5678'), { ok: false, problem: 'personal-info' });
  assert.deepEqual(checkWish('mail me a@b.co'), { ok: false, problem: 'personal-info' });
  assert.deepEqual(checkWish('see https://example.com'), { ok: false, problem: 'personal-info' });
  assert.deepEqual(checkWish('  2027년에는   가족 모두 건강하기를 '), { ok: true, text: '2027년에는 가족 모두 건강하기를' });
});

test('layout: 한 페이지 60개가 서로 겹치지 않고 나뭇잎 아래, 가지 바깥에 걸린다', () => {
  const slots = Array.from({ length: PER_PAGE }, (_, i) => slotFor(i));
  for (const s of slots) {
    const r = Math.hypot(s.x, s.z);
    assert.ok(r >= 5 && r <= 6, `radius ${r}`);
    assert.ok(s.y + ORNAMENT_H / 2 <= 6.8, `top ${s.y + ORNAMENT_H / 2} must stay under the canopy`);
    assert.ok(s.y - ORNAMENT_H / 2 >= 2.5, 'above the planting');
    assert.ok(s.top === STRING_TOP && s.top > s.y);
  }
  for (let a = 0; a < slots.length; a++) {
    for (let b = a + 1; b < slots.length; b++) {
      const A = slots[a];
      const B = slots[b];
      let dAng = Math.abs(A.angle - B.angle) % (2 * Math.PI);
      dAng = Math.min(dAng, 2 * Math.PI - dAng);
      const arc = dAng * Math.min(Math.hypot(A.x, A.z), Math.hypot(B.x, B.z));
      // 각도가 다르면 오너먼트 폭보다 떨어져 있어야 한다(줄도 서로 지나지 않는다)
      assert.ok(arc > ORNAMENT_W, `slots ${a} and ${b} overlap (arc ${arc.toFixed(3)})`);
    }
  }
});

test('layout: 이웃한 자리는 높이가 엇갈린다', () => {
  const byAngle = Array.from({ length: PER_PAGE }, (_, i) => slotFor(i)).sort((p, q) => p.angle - q.angle);
  for (let i = 1; i < byAngle.length; i++) assert.notEqual(byAngle[i].y, byAngle[i - 1].y);
});

test('layout: 페이지 나누기 (지우지 않고 넘긴다)', () => {
  assert.equal(pageCount(0), 1);
  assert.equal(pageCount(60), 1);
  assert.equal(pageCount(61), 2);
  assert.equal(pageOfIndex(59), 0);
  assert.equal(pageOfIndex(60), 1);
  const items = Array.from({ length: 125 }, (_, i) => i);
  assert.deepEqual(pageItems(items, 2), [120, 121, 122, 123, 124]);
  assert.equal(pageItems(items, 0).length + pageItems(items, 1).length + pageItems(items, 2).length, 125);
});

test('supabaseStore: anon 키로 REST를 부르고, 보내는 값은 text와 design뿐이다', async () => {
  const calls: { url: string; init: RequestInit }[] = [];
  const fake = (async (url: string, init: RequestInit = {}) => {
    calls.push({ url, init });
    if (url.includes('/wishes?') && (!init.method || init.method === 'GET')) {
      return new Response(JSON.stringify([{ id: 'a', text: 'hi', design: 9, created_at: '2026-12-17T00:00:00Z' }]), { status: 200 });
    }
    if (url.includes('/wishes?') && init.method === 'POST') {
      const body = JSON.parse(String(init.body));
      return new Response(JSON.stringify([{ id: 'b', created_at: '2026-12-17T00:00:00Z', ...body }]), { status: 201 });
    }
    return new Response(null, { status: 201 });
  }) as typeof fetch;
  const s = supabaseStore('https://demo.supabase.co/', 'anon-key', fake);
  assert.equal(s.mode, 'shared');
  const list = await s.list();
  assert.equal(list[0].design, 5, 'design is clamped to 1–5');
  assert.equal(calls[0].url, 'https://demo.supabase.co/rest/v1/wishes?select=id,text,design,created_at&order=created_at.asc,id.asc');
  assert.equal((calls[0].init.headers as Record<string, string>).apikey, 'anon-key');
  const w = await s.add('새해 소원', 3);
  assert.equal(w.id, 'b');
  assert.deepEqual(JSON.parse(String(calls[1].init.body)), { text: '새해 소원', design: 3 });
  await s.report('b');
  assert.equal(calls[2].url, 'https://demo.supabase.co/rest/v1/wish_reports');
  assert.deepEqual(JSON.parse(String(calls[2].init.body)), { wish_id: 'b' });
});

test('supabaseStore: 실패하면 오류를 던진다(화면이 다시 시도 안내를 보여 준다)', async () => {
  const fake = (async () => new Response('no', { status: 401 })) as typeof fetch;
  await assert.rejects(supabaseStore('https://x.supabase.co', 'k', fake).add('a', 1));
});

test('localStore: 연결이 없을 때 이 브라우저에만 쌓이고, 신고하면 숨긴다', async () => {
  const mem = new Map<string, string>();
  const storage = {
    getItem: (k: string) => mem.get(k) ?? null,
    setItem: (k: string, v: string) => void mem.set(k, v),
  } as Storage;
  const s = localStore(storage);
  assert.equal(s.mode, 'local');
  const a = await s.add('하나', 1);
  await s.add('둘', 2);
  assert.equal((await s.list()).length, 2);
  await s.report(a.id);
  assert.deepEqual((await s.list()).map((w) => w.text), ['둘']);
});
