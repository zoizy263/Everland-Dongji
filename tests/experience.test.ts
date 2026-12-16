// 실행: npm test  (Node 22.18+ 내장 TypeScript 실행 + node:test, 추가 패키지 없음)
import test from 'node:test';
import assert from 'node:assert/strict';
import { saveEmotions, loadEmotions, markRemoved, clearEmotions } from '../src/experience/emotions.ts';
import { BeanSystem, segmentHitsSphere } from '../src/experience/beans.ts';
import { ThrowDetector, isOpenHand, pointerThrow, type Landmark } from '../src/experience/gesture.ts';
import { ClearingController, assignZones } from '../src/experience/clearing.ts';

function mem() {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) };
}

test('감정: 저장·복원·중복 제거 방지·빈 입력', () => {
  const s = mem();
  const list = saveEmotions(['  불안  ', '', '아쉬움'], s);
  assert.deepEqual(list.map((e) => e.text), ['불안', '아쉬움']);
  assert.equal(loadEmotions(s).length, 2);
  assert.equal(markRemoved('e1', s), true);
  assert.equal(markRemoved('e1', s), false);
  assert.equal(loadEmotions(s)[0].removed, true);
  saveEmotions([], s);
  assert.deepEqual(loadEmotions(s), []);
  s.setItem('everland-dongji:emotions', '{broken');
  assert.deepEqual(loadEmotions(s), []);
  clearEmotions(s);
});

test('팥: 앞으로 날아가 중력으로 떨어진다', () => {
  const sys = new BeanSystem({ count: 1, spread: 0 }, () => 0.5);
  sys.throwBeans({ x: 0, y: 1.5, z: 0 }, { x: 0, y: 0, z: -1 });
  for (let i = 0; i < 20; i++) sys.step(1 / 60, []);
  const b = sys.beans[0];
  assert.ok(b.p.z < -3, `z=${b.p.z}`);
  assert.ok(b.v.y < 0, '아래로 떨어지는 중');
});

test('팥: 감정 구에 맞으면 한 번만 Hit, 팥은 사라진다', () => {
  const sys = new BeanSystem({ count: 5, spread: 0 }, () => 0.5);
  // 중력으로 떨어지는 만큼 살짝 위로 던진다(실제 손동작 방향도 위쪽 성분이 있다)
  sys.throwBeans({ x: 0, y: 2, z: 0 }, { x: 0, y: 0.15, z: -1 });
  const target = { id: 'e1', center: { x: 0, y: 2, z: -6 }, radius: 0.8 };
  let hits = 0;
  for (let i = 0; i < 120; i++) hits += sys.step(1 / 60, [target]).length;
  assert.equal(hits, 5);
  assert.equal(sys.beans.length, 0);
});

test('팥: 큰 dt에서도 얇은 구를 뚫지 않는다(선분 판정, dt 상한)', () => {
  assert.equal(segmentHitsSphere({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: -10 }, { x: 0, y: 0, z: -5 }, 0.1), true);
  assert.equal(segmentHitsSphere({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: -10 }, { x: 1, y: 0, z: -5 }, 0.1), false);
  const sys = new BeanSystem({ count: 1, spread: 0, speed: 40 }, () => 0.5);
  sys.throwBeans({ x: 0, y: 2, z: 0 }, { x: 0, y: 0, z: -1 });
  let hit = 0;
  for (let i = 0; i < 30; i++) hit += sys.step(1, [{ id: 'a', center: { x: 0, y: 2, z: -3 }, radius: 0.2 }]).length;
  assert.equal(hit, 1);
});

test('팥: 최대 개수를 넘지 않는다', () => {
  const sys = new BeanSystem({ maxBeans: 50, count: 14 });
  for (let i = 0; i < 10; i++) sys.throwBeans({ x: 0, y: 1, z: 0 }, { x: 0, y: 0.2, z: -1 });
  assert.ok(sys.beans.length <= 50);
});

// 손 랜드마크 합성: 편 손 / 주먹
function hand(cx: number, cy: number, open: boolean): Landmark[] {
  const lm: Landmark[] = Array.from({ length: 21 }, () => ({ x: cx, y: cy }));
  lm[0] = { x: cx, y: cy + 0.1 };
  lm[9] = { x: cx, y: cy };
  for (const [pip, tip, dx] of [[6, 8, -0.03], [10, 12, 0], [14, 16, 0.03], [18, 20, 0.06]] as const) {
    lm[pip] = { x: cx + dx, y: cy - 0.03 };
    lm[tip] = open ? { x: cx + dx, y: cy - 0.09 } : { x: cx + dx, y: cy + 0.03 };
  }
  return lm;
}

test('손: 편 손과 주먹을 구분한다', () => {
  assert.equal(isOpenHand(hand(0.5, 0.5, true)), true);
  assert.equal(isOpenHand(hand(0.5, 0.5, false)), false);
});

test('손: 편 손으로 휘두르면 던지고, 쿨다운 동안은 다시 던지지 않는다', () => {
  const d = new ThrowDetector({ mirror: true, cooldownMs: 450 });
  const events = [];
  let t = 0;
  for (let i = 0; i < 12; i++, t += 33) {
    const e = d.update(hand(0.3 + i * 0.06, 0.5, true), t);
    if (e) events.push(e);
  }
  assert.equal(events.length, 1, '쿨다운 안에서는 한 번');
  assert.ok(events[0].swipe.x < 0, '거울 모드: 영상에서 오른쪽 이동 → 화면에서 왼쪽');
});

test('손: 가만히 편 손, 쥔 손으로 휘두르기는 던지지 않는다(오인식 방지)', () => {
  const d = new ThrowDetector();
  let n = 0;
  for (let i = 0; i < 30; i++) if (d.update(hand(0.5, 0.5, true), i * 33)) n++;
  for (let i = 0; i < 12; i++) if (d.update(hand(0.2 + i * 0.06, 0.5, false), 1000 + i * 33)) n++;
  assert.equal(n, 0);
  assert.equal(d.update(null, 2000), null);
});

test('마우스 대체 입력', () => {
  const e = pointerThrow(150, 50, { left: 100, top: 0, width: 200, height: 100 }, 0);
  assert.deepEqual(e.screen, { x: 0.25, y: 0.5 });
});

test('진행: 구역 점등은 구역의 감정이 모두 사라질 때 한 번, 완료 시 전체 점등 한 번', () => {
  const calls: string[] = [];
  const slots = assignZones(
    [{ id: 'e1', text: 'a', removed: false }, { id: 'e2', text: 'b', removed: false }, { id: 'e3', text: 'c', removed: false }],
    ['plaza', 'garden'],
  );
  assert.deepEqual(slots.map((s) => s.zone), ['plaza', 'garden', 'plaza']);
  let complete = 0;
  const c = new ClearingController(slots, { lightZone: (z) => calls.push(z), lightAll: () => calls.push('ALL') }, { onComplete: () => complete++ }, 2);
  c.hit('e1'); c.hit('e1'); c.hit('e1'); // 세 번째는 무시
  assert.deepEqual(calls, []); // plaza에 e3가 남아 있다
  c.hit('e2'); c.hit('e2');
  assert.deepEqual(calls, ['garden']);
  c.hit('e3'); assert.equal(c.dissolve('e3'), 0.5); c.hit('e3');
  assert.deepEqual(calls, ['garden', 'plaza', 'ALL']);
  c.hit('e3');
  assert.equal(complete, 1);
  assert.equal(c.remaining, 0);
});

test('진행: 재진입 시 이미 제거한 감정 복원, 감정이 없으면 바로 완료', () => {
  const calls: string[] = [];
  const c = new ClearingController(
    [{ id: 'e1', text: 'a', zone: 'z' }],
    { lightZone: (z) => calls.push(z), lightAll: () => calls.push('ALL') },
  );
  c.restore([{ id: 'e1', text: 'a', removed: true }]);
  assert.equal(c.complete, true);
  assert.deepEqual(calls, ['z', 'ALL']);
  let done = 0;
  const empty = new ClearingController([], { lightZone() {}, lightAll() {} }, { onComplete: () => done++ });
  empty.begin(); empty.begin();
  assert.equal(done, 1);
});
