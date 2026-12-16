/**
 * 감정(Ch02 입력) 보관소 — 최종 기획 STEP 2
 * - 페이지 전환(메인 → 3D 맵) 중에도 사라지지 않도록 sessionStorage에 둔다. 탭을 닫으면 지워진다.
 * - 서버 전송, localStorage, 쿠키는 쓰지 않는다. 사용자가 적지 않은 감정은 만들지 않는다.
 */
export interface Emotion {
  id: string;
  text: string;
  removed: boolean;
}

const KEY = 'everland-dongji:emotions';
export const MAX_TEXT = 120; // Ch02 입력창 maxlength와 같다

type StorageLike = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

function store(): StorageLike | null {
  try {
    return typeof sessionStorage === 'undefined' ? null : sessionStorage;
  } catch {
    return null; // 개인정보 보호 모드 등에서 접근이 막힌 경우
  }
}

export function saveEmotions(texts: readonly string[], s: StorageLike | null = store()): Emotion[] {
  const list = texts
    .map((t) => t.trim().slice(0, MAX_TEXT))
    .filter(Boolean)
    .map((text, i) => ({ id: `e${i + 1}`, text, removed: false }));
  if (s) {
    if (list.length) s.setItem(KEY, JSON.stringify(list));
    else s.removeItem(KEY);
  }
  return list;
}

export function loadEmotions(s: StorageLike | null = store()): Emotion[] {
  if (!s) return [];
  try {
    const raw = JSON.parse(s.getItem(KEY) ?? '[]');
    if (!Array.isArray(raw)) return [];
    return raw
      .filter((e) => e && typeof e.id === 'string' && typeof e.text === 'string')
      .map((e) => ({ id: e.id, text: e.text.slice(0, MAX_TEXT), removed: e.removed === true }));
  } catch {
    return [];
  }
}

/** 제거 표시. 이미 제거된 감정이면 false를 돌려 중복 처리를 막는다. */
export function markRemoved(id: string, s: StorageLike | null = store()): boolean {
  const list = loadEmotions(s);
  const e = list.find((x) => x.id === id);
  if (!e || e.removed) return false;
  e.removed = true;
  s?.setItem(KEY, JSON.stringify(list));
  return true;
}

export function clearEmotions(s: StorageLike | null = store()) {
  s?.removeItem(KEY);
}
