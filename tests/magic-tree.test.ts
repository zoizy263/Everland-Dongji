import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkWish, localStore, supabaseStore, MAX_WISH } from '../src/magic-tree/store.ts';
import { readFileSync } from 'node:fs';
import { ORNAMENT_H, ORNAMENT_W, PER_PAGE, STRING, attachPoint, ornamentCenter, pageCount, pageItems, pageOfSlot } from '../src/magic-tree/layout.ts';
import { ANCHORS } from '../src/magic-tree/anchors.ts';

test('checkWish: 빈 값, 긴 값, 개인정보를 막고 공백을 정리한다', () => {
  assert.deepEqual(checkWish('   '), { ok: false, problem: 'empty' });
  assert.deepEqual(checkWish('가'.repeat(MAX_WISH + 1)), { ok: false, problem: 'too-long' });
  assert.deepEqual(checkWish('가'.repeat(MAX_WISH)), { ok: true, text: '가'.repeat(MAX_WISH) });
  assert.deepEqual(checkWish('연락 주세요 010-1234-5678'), { ok: false, problem: 'personal-info' });
  assert.deepEqual(checkWish('mail me a@b.co'), { ok: false, problem: 'personal-info' });
  assert.deepEqual(checkWish('see https://example.com'), { ok: false, problem: 'personal-info' });
  assert.deepEqual(checkWish('  2027년에는   가족 모두 건강하기를 '), { ok: true, text: '2027년에는 가족 모두 건강하기를' });
});

test('layout: 60개 자리가 V6 잎 덩어리 아래 면에 있고 서로 겹치지 않는다', () => {
  assert.equal(PER_PAGE, 60);
  assert.equal(ANCHORS.length, PER_PAGE);
  for (const [x, y, z] of ANCHORS) {
    const r = Math.hypot(x, z);
    // V6 잎: 반지름 약 10 안, 높이 7.2–14.6. 매다는 점은 잎 덩어리 아래쪽 면(6.8–11)이고 바깥 둘레(4.5 이상)다
    assert.ok(r >= 4.5 && r <= 10.6, `radius ${r}`);
    assert.ok(y >= 6.8 && y <= 11, `attach height ${y}`);
    // 오너먼트 아래 끝이 화단(높이 약 0.9)과 걷는 사람 눈높이(2.4)보다 위
    assert.ok(y - STRING - ORNAMENT_H > 3, 'hangs well above the plaza');
  }
  for (let a = 0; a < ANCHORS.length; a++) {
    for (let b = a + 1; b < ANCHORS.length; b++) {
      const [ax, ay, az] = ANCHORS[a];
      const [bx, by, bz] = ANCHORS[b];
      assert.ok(Math.hypot(ax - bx, ay - by, az - bz) >= 1.3, `anchors ${a} and ${b} are too close`);
      // 위아래로 겹쳐 매달리지 않도록 수평으로도 오너먼트 폭보다 떨어져 있다
      assert.ok(Math.hypot(ax - bx, az - bz) > ORNAMENT_W, `anchors ${a} and ${b} stack`);
    }
  }
});

test('layout: 앞쪽 자리부터 채운다 (광장 시작 카메라가 +z에서 본다)', () => {
  const frontHalf = ANCHORS.slice(0, 20).filter(([, , z]) => z > 0).length;
  assert.ok(frontHalf >= 16, `first 20 anchors facing the camera: ${frontHalf}`);
});

test('layout: anchors.ts와 schema.sql의 tree_anchors가 같다', () => {
  const sql = readFileSync(new URL('../supabase/schema.sql', import.meta.url), 'utf8');
  const rows = [...sql.matchAll(/^\s*\((\d+), (-?[\d.]+), (-?[\d.]+), (-?[\d.]+)\)/gm)].map((m) => [Number(m[2]), Number(m[3]), Number(m[4])]);
  assert.deepEqual(rows, ANCHORS.map((a) => [...a]));
});

test('layout: 저장된 좌표를 쓰고, 없으면 자리 번호로 계산한다', () => {
  assert.deepEqual(attachPoint({ slot: 3, pos_x: 1, pos_y: 8, pos_z: 2 }), { x: 1, y: 8, z: 2 });
  const [x, y, z] = ANCHORS[5];
  assert.deepEqual(attachPoint({ slot: 65 }), { x, y, z }, '61번째부터는 다음 페이지의 같은 자리');
  const c = ornamentCenter({ slot: 0 });
  assert.equal(c.top, ANCHORS[0][1]);
  assert.ok(Math.abs(c.top - c.y - (STRING + ORNAMENT_H / 2)) < 1e-9);
});

test('layout: 페이지 나누기는 자리 번호로 (지우지 않고, 숨긴 소원이 있어도 자리가 바뀌지 않는다)', () => {
  const items = Array.from({ length: 125 }, (_, i) => ({ slot: i })).filter((w) => w.slot !== 7);
  assert.equal(pageCount([]), 1);
  assert.equal(pageCount(items.slice(0, 59)), 1);
  assert.equal(pageCount(items), 3);
  assert.equal(pageOfSlot(59), 0);
  assert.equal(pageOfSlot(60), 1);
  assert.deepEqual(pageItems(items, 2).map((w) => w.slot), [120, 121, 122, 123, 124]);
  assert.equal(pageItems(items, 0).length, 59, '숨긴 7번 자리는 비어 있고 다른 소원이 옮겨 오지 않는다');
});

test('supabaseStore: anon 키로 REST를 부르고, 보내는 값은 id·text·design뿐이다', async () => {
  const calls: { url: string; init: RequestInit }[] = [];
  const fake = (async (url: string, init: RequestInit = {}) => {
    calls.push({ url, init });
    if (url.includes('/wishes?') && (!init.method || init.method === 'GET')) {
      return new Response(JSON.stringify([{ id: 'a', text: 'hi', design: 9, created_at: '2026-12-17T00:00:00Z', slot: 0, pos_x: 1, pos_y: 9, pos_z: 9 }]), { status: 200 });
    }
    if (url.includes('/wishes?') && init.method === 'POST') {
      const body = JSON.parse(String(init.body));
      return new Response(JSON.stringify([{ created_at: '2026-12-17T00:00:00Z', slot: 1, pos_x: 2, pos_y: 8, pos_z: 7, ...body }]), { status: 201 });
    }
    return new Response(null, { status: 201 });
  }) as typeof fetch;
  const s = supabaseStore('https://demo.supabase.co/', 'anon-key', fake);
  assert.equal(s.mode, 'shared');
  const list = await s.list();
  assert.equal(list[0].design, 5, 'design is clamped to 1–5');
  assert.equal(list[0].slot, 0);
  assert.equal(calls[0].url, 'https://demo.supabase.co/rest/v1/wishes?select=id,text,design,created_at,slot,pos_x,pos_y,pos_z&order=slot.asc,created_at.asc,id.asc');
  assert.equal((calls[0].init.headers as Record<string, string>).apikey, 'anon-key');
  const w = await s.add('새해 소원', 3, '11111111-1111-4111-8111-111111111111');
  assert.equal(w.id, '11111111-1111-4111-8111-111111111111');
  assert.deepEqual([w.slot, w.pos_x, w.pos_y, w.pos_z], [1, 2, 8, 7], '자리와 좌표는 서버가 정한 값');
  assert.deepEqual(JSON.parse(String(calls[1].init.body)), { id: '11111111-1111-4111-8111-111111111111', text: '새해 소원', design: 3 });
  await s.report(w.id);
  assert.equal(calls[2].url, 'https://demo.supabase.co/rest/v1/wish_reports');
  assert.deepEqual(JSON.parse(String(calls[2].init.body)), { wish_id: w.id });
});

test('supabaseStore: 예전 anon 키(JWT)는 Authorization에도, 새 publishable 키는 apikey 헤더에만 넣는다', async () => {
  const seen: Record<string, string>[] = [];
  const fake = (async (_url: string, init: RequestInit = {}) => {
    seen.push(init.headers as Record<string, string>);
    return new Response('[]', { status: 200 });
  }) as typeof fetch;
  await supabaseStore('https://x.supabase.co', 'eyJhbGciOi.legacy', fake).list();
  await supabaseStore('https://x.supabase.co', 'sb_publishable_abc', fake).list();
  assert.equal(seen[0].Authorization, 'Bearer eyJhbGciOi.legacy');
  assert.equal(seen[1].apikey, 'sb_publishable_abc');
  assert.equal(seen[1].Authorization, undefined);
});

test('supabaseStore: 같은 id를 다시 보내면(409) 새로 만들지 않고 저장된 소원을 돌려준다', async () => {
  const saved = { id: 'x', text: '한 번만', design: 2, created_at: 't', slot: 4, pos_x: 1, pos_y: 9, pos_z: 3 };
  const calls: string[] = [];
  const fake = (async (url: string, init: RequestInit = {}) => {
    calls.push(`${init.method ?? 'GET'} ${url}`);
    if (init.method === 'POST') return new Response(JSON.stringify({ code: '23505' }), { status: 409 });
    return new Response(JSON.stringify([saved]), { status: 200 });
  }) as typeof fetch;
  const w = await supabaseStore('https://x.supabase.co', 'k', fake).add('한 번만', 2, 'x');
  assert.deepEqual(w, saved);
  assert.match(calls[1], /^GET .*\/wishes\?select=.*&id=eq\.x$/);
});

test('supabaseStore: 실패하면 오류를 던진다(화면이 다시 시도 버튼을 보여 준다)', async () => {
  const fake = (async () => new Response('no', { status: 401 })) as typeof fetch;
  await assert.rejects(supabaseStore('https://x.supabase.co', 'k', fake).add('a', 1, 'id'));
  const offline = (async () => {
    throw new TypeError('Failed to fetch');
  }) as typeof fetch;
  await assert.rejects(supabaseStore('https://x.supabase.co', 'k', offline).list(), (e: Error & { kind?: string }) => e.kind === 'network');
});

test('localStore: 연결이 없을 때 이 브라우저에만 쌓이고, 같은 id는 한 번만, 신고하면 숨긴다', async () => {
  const mem = new Map<string, string>();
  const storage = {
    getItem: (k: string) => mem.get(k) ?? null,
    setItem: (k: string, v: string) => void mem.set(k, v),
  } as Storage;
  const s = localStore(storage);
  assert.equal(s.mode, 'local');
  const a = await s.add('하나', 1, 'a');
  await s.add('하나', 1, 'a');
  const b = await s.add('둘', 2, 'b');
  assert.equal((await s.list()).length, 2);
  assert.deepEqual([a.slot, b.slot], [0, 1]);
  assert.deepEqual([b.pos_x, b.pos_y, b.pos_z], [...ANCHORS[1]]);
  await s.report(a.id);
  assert.deepEqual((await s.list()).map((w) => w.text), ['둘']);
});
