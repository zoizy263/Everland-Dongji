import { test } from 'node:test';
import assert from 'node:assert/strict';

// 브라우저의 sessionStorage·localStorage 흉내
const makeStorage = () => {
  const m = new Map<string, string>();
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
    keys: () => [...m.keys()],
  };
};
const session = makeStorage();
const local = makeStorage();
Object.assign(globalThis, { sessionStorage: session, localStorage: local });

const { saveEmotions, loadEmotions } = await import('../src/experience/emotions.ts');
const { KEYS, completeRitual, resetJourney, ritualDone, setItem } = await import('../src/scripts/journey.ts');

test('journey: 액막이를 마치면 부정적인 감정을 지우고 완료만 남긴다', () => {
  saveEmotions(['걱정 하나', '불안 둘']);
  assert.equal(loadEmotions().length, 2);
  completeRitual();
  assert.equal(loadEmotions().length, 0);
  assert.equal(session.getItem('everland-dongji:emotions'), null);
  assert.ok(ritualDone());
});

test('journey: 다시 체험하기는 이 탭의 상태만 지우고 매직트리 소원·내 오너먼트 표시는 그대로 둔다', () => {
  saveEmotions(['다시 적은 걱정']);
  setItem(KEYS.step, '5');
  setItem(KEYS.pendingWish, '{}');
  setItem(KEYS.savedWish, '{}');
  local.setItem('everland-dongji:my-wishes', '["w1"]');
  local.setItem('everland-dongji:wishes-local', '[{"id":"w1"}]');
  resetJourney();
  assert.deepEqual(session.keys(), []);
  assert.equal(ritualDone(), false);
  assert.equal(local.getItem('everland-dongji:my-wishes'), '["w1"]');
  assert.equal(local.getItem('everland-dongji:wishes-local'), '[{"id":"w1"}]');
});
