/**
 * V6 나무에 오너먼트를 거는 자리 (렌더러와 무관한 순수 계산, tests/magic-tree.test.ts)
 *
 * V6 나무의 실제 치수(src/v6/main.js)에서 정했다:
 * - 나뭇잎 덩어리는 반지름 0–10, 높이 약 7.0 위에 있다 → 오너먼트는 그 아래(꼭대기 6.8 이하)에 둔다.
 * - 굵은 가지는 반지름 1.5–3.5를 지난다 → 오너먼트는 반지름 5.2–5.6에 둔다(가지와 화단 위, 걷는 길 6.2 안쪽).
 * - 한 화면(페이지)에 60개. 각 오너먼트는 자기 각도(6°)를 가지므로 줄이 서로의 오너먼트를 지나지 않는다.
 *   반지름 5.2에서 6°는 약 0.54로 오너먼트 폭 0.42보다 넓어 겹치지 않는다.
 * - 이웃한 각도는 높이를 엇갈리게 해 한 줄로 늘어서 보이지 않게 한다.
 * 소원이 60개를 넘으면 지우지 않고 다음 페이지로 넘긴다(만든 순서대로, 자리는 바뀌지 않는다).
 */
export const PER_PAGE = 60;
export const ORNAMENT_W = 0.42;
export const ORNAMENT_H = 0.71; // 이미지 160×270 비율
export const STRING_TOP = 7.4; // 잎 덩어리 안쪽으로 들어가 가지에 묶인 것처럼 보인다

const ROWS = [3.3, 5.5, 4.0, 6.05, 4.75]; // 이웃끼리 높이가 엇갈리는 순서
const RADII = [5.2, 5.6];

export interface Slot {
  x: number;
  y: number;
  z: number;
  /** 줄 위쪽 끝 높이 */
  top: number;
  angle: number;
}

export function slotFor(indexInPage: number): Slot {
  const i = ((indexInPage % PER_PAGE) + PER_PAGE) % PER_PAGE;
  // 앞쪽(카메라 시작 방향 +z)부터 채운다: 0, +6°, −6°, +12°, …
  const k = i === 0 ? 0 : Math.ceil(i / 2) * (i % 2 ? 1 : -1);
  const angle = Math.PI / 2 + (k * 2 * Math.PI) / PER_PAGE;
  const y = ROWS[i % ROWS.length];
  const r = RADII[Math.floor(i / ROWS.length) % RADII.length];
  return { x: Math.cos(angle) * r, y, z: Math.sin(angle) * r, top: STRING_TOP, angle };
}

export const pageCount = (total: number) => Math.max(1, Math.ceil(total / PER_PAGE));
export const pageOfIndex = (index: number) => Math.floor(index / PER_PAGE);
export function pageItems<T>(items: T[], page: number): T[] {
  return items.slice(page * PER_PAGE, page * PER_PAGE + PER_PAGE);
}
