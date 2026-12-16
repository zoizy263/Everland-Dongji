/**
 * 체험 진행 상태 (2026-12-18 최종 수정 6절)
 * 이 탭의 sessionStorage에만 둔다. 서버로 보내지 않는다.
 * - 감정(부정적인 기억): src/experience/emotions.ts — 3D 액막이를 마치면 지운다.
 * - 액막이 완료 표시, 지금 단계, 저장 중인 소원의 중복 방지 키
 * '다시 체험하기'는 이것들만 지운다. 매직트리의 소원·오너먼트(공용 저장소)와 '내 오너먼트' 표시는 건드리지 않는다.
 */
import { clearEmotions } from '../experience/emotions.ts';

export const KEYS = {
  step: 'everland-dongji:step',
  ritual: 'everland-dongji:ritual',
  pendingWish: 'everland-dongji:wish-pending',
  savedWish: 'everland-dongji:wish-saved',
} as const;

const session = (): Storage | null => {
  try {
    return typeof sessionStorage === 'undefined' ? null : sessionStorage;
  } catch {
    return null;
  }
};

export function getItem(key: string): string | null {
  try {
    return session()?.getItem(key) ?? null;
  } catch {
    return null;
  }
}
export function setItem(key: string, value: string) {
  try {
    session()?.setItem(key, value);
  } catch {
    /* 저장할 수 없으면 이번 화면에서만 기억한다 */
  }
}
export function removeItem(key: string) {
  try {
    session()?.removeItem(key);
  } catch {
    /* 없음 */
  }
}

export const ritualDone = () => getItem(KEYS.ritual) === 'done';

/** 3D 액막이를 마쳤다: 완료 표시를 남기고, 적었던 부정적인 감정은 바로 지운다 */
export function completeRitual() {
  setItem(KEYS.ritual, 'done');
  clearEmotions();
}

/** 다시 체험하기: 이 탭의 체험 상태만 처음으로 */
export function resetJourney() {
  clearEmotions();
  for (const k of Object.values(KEYS)) removeItem(k);
}
