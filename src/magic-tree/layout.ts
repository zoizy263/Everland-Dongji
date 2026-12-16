/**
 * V6 나무에 오너먼트를 거는 자리 (렌더러와 무관한 순수 계산, tests/magic-tree.test.ts)
 *
 * 2026-12-18 최종 수정 5절: 나무 아래 빈 공중에 늘어선 고리 배치를 버리고,
 * V6 나무의 실제 잎 덩어리 아래쪽 면에서 고른 매다는 점(anchors.ts, scripts/tree/make-anchors.mjs)에 짧은 줄로 매단다.
 * - 자리 번호(slot)는 공용 저장소가 소원마다 순서대로 정해 함께 저장한다(supabase/schema.sql).
 *   매다는 점 좌표(pos)도 저장하므로 새로고침, 재접속, 다른 기기에서도 같은 자리에 걸린다.
 * - 좌표는 나무 밑동을 원점으로 한 3D 장면 단위라 화면 크기와 무관하게 나무에 대한 위치가 같다.
 * - 한 화면(페이지)에 60개. 61번째부터는 다음 페이지의 같은 자리에 걸린다(지우거나 덮어쓰지 않는다).
 */
import { ANCHORS } from './anchors.ts';

export const PER_PAGE = ANCHORS.length; // 60
export const ORNAMENT_W = 0.5;
export const ORNAMENT_H = 0.84; // 이미지 160×270 비율 (2026-12-18: 잎 아래에서도 무늬가 보이도록 0.42 → 0.5 폭)
export const STRING = 0.28; // 잎 덩어리 아래 면에서 오너먼트 꼭대기까지

export interface Placed {
  slot: number;
  pos_x?: number | null;
  pos_y?: number | null;
  pos_z?: number | null;
}

/** 매다는 점(줄 위 끝) */
export function anchorFor(slot: number): { x: number; y: number; z: number } {
  const i = ((slot % PER_PAGE) + PER_PAGE) % PER_PAGE;
  const [x, y, z] = ANCHORS[i];
  return { x, y, z };
}

/** 저장된 좌표가 있으면 그것을, 없으면(예전 자료) 자리 번호로 계산한 점을 쓴다 */
export function attachPoint(w: Placed): { x: number; y: number; z: number } {
  if ([w.pos_x, w.pos_y, w.pos_z].every((v) => typeof v === 'number' && Number.isFinite(v))) {
    return { x: w.pos_x!, y: w.pos_y!, z: w.pos_z! };
  }
  return anchorFor(w.slot);
}

/** 오너먼트 가운데: 매다는 점에서 줄 길이와 오너먼트 반 높이만큼 아래 */
export function ornamentCenter(w: Placed) {
  const a = attachPoint(w);
  return { x: a.x, y: a.y - STRING - ORNAMENT_H / 2, z: a.z, top: a.y };
}

export const pageOfSlot = (slot: number) => Math.floor(Math.max(0, slot) / PER_PAGE);
export function pageCount(items: Placed[]): number {
  return items.reduce((m, w) => Math.max(m, pageOfSlot(w.slot) + 1), 1);
}
export function pageItems<T extends Placed>(items: T[], page: number): T[] {
  return items.filter((w) => pageOfSlot(w.slot) === page);
}
