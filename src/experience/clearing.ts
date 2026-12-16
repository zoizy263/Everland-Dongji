/**
 * 액막이 진행 관리 — 최종 기획 STEP 4·6
 * 감정 오브젝트의 체력, 제거(중복 방지), 구역 점등, 완료 판정을 맡는다. 렌더링과 조명은 LightingPort로 내보낸다.
 *
 * ⚠ LightingPort는 이 프로젝트 쪽 인터페이스다. V7의 setAll()/setZone()/darken()/setEmotions()/removeEmotion()/getEmotions()
 *   실제 시그니처는 V7 코드와 README를 받은 뒤 확인해서 어댑터로 연결한다. 여기서 V7의 호출 방식을 가정하지 않는다.
 */
import type { Emotion } from './emotions';

export interface LightingPort {
  /** 구역 조명을 켠다 (이미 켜진 구역에 다시 불러도 안전해야 한다) */
  lightZone(zone: string): void;
  /** 전체 조명을 켠다 (모든 액막이 완료) */
  lightAll(): void;
}

export interface EmotionSlot {
  id: string;
  text: string;
  zone: string;
}

export interface ClearingEvents {
  onDamage?: (id: string, hpLeft: number) => void;
  onRemoved?: (id: string, zone: string) => void;
  onComplete?: () => void;
}

export class ClearingController {
  private hp = new Map<string, number>();
  private removed = new Set<string>();
  private litZones = new Set<string>();
  private done = false;
  readonly slots: readonly EmotionSlot[];
  private lights: LightingPort;
  private events: ClearingEvents;
  private hitsToClear: number;

  /** hitsToClear: 감정 하나를 없애는 데 필요한 팥 알 수 */
  constructor(slots: readonly EmotionSlot[], lights: LightingPort, events: ClearingEvents = {}, hitsToClear = 6) {
    this.slots = slots;
    this.lights = lights;
    this.events = events;
    this.hitsToClear = hitsToClear;
    for (const s of slots) this.hp.set(s.id, hitsToClear);
  }

  /** 체험 시작. 사용자가 입력을 건너뛰어 감정이 없으면 바로 완료로 처리한다(감정을 지어내지 않는다) */
  begin() {
    if (!this.done && this.slots.length === 0) {
      this.done = true;
      this.lights.lightAll();
      this.events.onComplete?.();
    }
  }

  /** 앞 단계 입력(sessionStorage)에서 이미 제거된 감정을 복원한다 (새로고침·재진입) */
  restore(emotions: readonly Emotion[]) {
    for (const e of emotions) if (e.removed && this.hp.has(e.id)) this.remove(e.id, true);
  }

  /** 팥 한 알이 맞았다. 체력이 0이 되면 제거된다. 제거된 감정은 무시한다. */
  hit(id: string): void {
    if (this.removed.has(id) || !this.hp.has(id)) return;
    const left = Math.max(0, (this.hp.get(id) ?? 0) - 1);
    this.hp.set(id, left);
    this.events.onDamage?.(id, left);
    if (left === 0) this.remove(id);
  }

  /** 0(그대로)–1(사라짐). 렌더러가 안개 크기·투명도에 쓴다 */
  dissolve(id: string): number {
    if (this.removed.has(id)) return 1;
    return 1 - (this.hp.get(id) ?? this.hitsToClear) / this.hitsToClear;
  }

  private remove(id: string, silent = false) {
    if (this.removed.has(id)) return;
    this.removed.add(id);
    this.hp.set(id, 0);
    const slot = this.slots.find((s) => s.id === id)!;
    if (!silent) this.events.onRemoved?.(id, slot.zone);
    // 이 구역에 남은 감정이 없을 때만 구역을 켠다. 이미 켜진 구역은 그대로 둔다
    const zoneLeft = this.slots.some((s) => s.zone === slot.zone && !this.removed.has(s.id));
    if (!zoneLeft && !this.litZones.has(slot.zone)) {
      this.litZones.add(slot.zone);
      this.lights.lightZone(slot.zone);
    }
    if (!this.done && this.removed.size === this.slots.length) {
      this.done = true;
      this.lights.lightAll();
      this.events.onComplete?.();
    }
  }

  get remaining() {
    return this.slots.length - this.removed.size;
  }
  get complete() {
    return this.done;
  }
  isRemoved(id: string) {
    return this.removed.has(id);
  }
}

/**
 * 감정을 구역에 나눈다. zones 순서대로 돌아가며 배정한다.
 * 실제 구역 이름과 배치 좌표(산책로·광장)는 V7 맵 데이터에서 가져온다.
 */
export function assignZones(emotions: readonly Emotion[], zones: readonly string[]): EmotionSlot[] {
  if (!zones.length) throw new Error('구역 목록이 비어 있습니다');
  return emotions.map((e, i) => ({ id: e.id, text: e.text, zone: zones[i % zones.length] }));
}
