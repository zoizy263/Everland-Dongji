/**
 * 손동작 → 팥 던지기 판정 — 최종 기획 STEP 5
 * 입력은 MediaPipe Hand Landmarker 형식의 21개 랜드마크(정규화 좌표 x,y ∈ 0–1, 영상 기준)다.
 * 손 인식 라이브러리 자체는 아직 넣지 않았다(외부 패키지는 승인 후 설치). 어떤 손 추적 코드든 랜드마크만 넘기면 된다.
 *
 * 판정 규칙
 * - 던지기 = "손을 편 상태" + "손목이 빠르게 움직임(휘두르기)". 쥔 주먹이 펴지는 순간도 던지기로 본다.
 * - 오인식 방지: 손을 편 상태가 연속 2프레임 이상, 속도가 문턱을 넘어야 한다.
 * - 쿨다운: 기본 450ms 동안 다시 던지지 않는다.
 * - 거울 모드: 셀피 카메라처럼 좌우를 뒤집어 화면 좌표로 바꾼다(mirror: true).
 */
export interface Landmark { x: number; y: number; z?: number }

export interface ThrowEvent {
  /** 화면 좌표(0–1, 왼쪽 위 원점, 거울 적용 후) — 3D 레이 캐스트의 출발점으로 쓴다 */
  screen: { x: number; y: number };
  /** 휘두른 방향(화면 기준 단위 벡터) */
  swipe: { x: number; y: number };
  /** 0–1.5 세기 */
  strength: number;
  time: number;
}

export interface GestureOptions {
  mirror: boolean;
  cooldownMs: number;
  /** 화면 폭 기준 초당 이동량 문턱 */
  minSpeed: number;
  openFrames: number;
}

export const DEFAULT_GESTURE_OPTIONS: GestureOptions = {
  mirror: true,
  cooldownMs: 450,
  minSpeed: 1.1,
  openFrames: 2,
};

const WRIST = 0;
const TIPS = [8, 12, 16, 20];
const PIPS = [6, 10, 14, 18];
const MIDDLE_MCP = 9;

/** 손가락 4개 중 3개 이상이 펴져 있으면 편 손 */
export function isOpenHand(lm: readonly Landmark[]): boolean {
  if (lm.length < 21) return false;
  const w = lm[WRIST];
  const palm = Math.hypot(lm[MIDDLE_MCP].x - w.x, lm[MIDDLE_MCP].y - w.y) || 1e-6;
  let open = 0;
  for (let i = 0; i < 4; i++) {
    const tip = Math.hypot(lm[TIPS[i]].x - w.x, lm[TIPS[i]].y - w.y);
    const pip = Math.hypot(lm[PIPS[i]].x - w.x, lm[PIPS[i]].y - w.y);
    if (tip > pip * 1.12 && tip > palm * 1.3) open++;
  }
  return open >= 3;
}

export class ThrowDetector {
  private opt: GestureOptions;
  private last: { x: number; y: number; t: number } | null = null;
  private openCount = 0;
  private wasClosed = false;
  private lastThrow = -Infinity;
  private vel = { x: 0, y: 0 };

  constructor(opt: Partial<GestureOptions> = {}) {
    this.opt = { ...DEFAULT_GESTURE_OPTIONS, ...opt };
  }

  /** 프레임마다 호출. 손이 없으면 null을 넘긴다. 던지기가 판정되면 이벤트를 돌려준다. */
  update(lm: readonly Landmark[] | null, timeMs: number): ThrowEvent | null {
    if (!lm || lm.length < 21) {
      this.last = null;
      this.openCount = 0;
      return null;
    }
    const cx = this.opt.mirror ? 1 - lm[MIDDLE_MCP].x : lm[MIDDLE_MCP].x;
    const cy = lm[MIDDLE_MCP].y;
    const open = isOpenHand(lm);
    if (this.last) {
      const dt = Math.max((timeMs - this.last.t) / 1000, 1 / 120);
      const vx = (cx - this.last.x) / dt;
      const vy = (cy - this.last.y) / dt;
      // 흔들림을 줄이는 지수 평활
      this.vel.x = this.vel.x * 0.5 + vx * 0.5;
      this.vel.y = this.vel.y * 0.5 + vy * 0.5;
    }
    this.last = { x: cx, y: cy, t: timeMs };

    const justOpened = open && this.wasClosed;
    if (open) this.openCount++;
    else this.openCount = 0;
    if (!open) this.wasClosed = true;

    const speed = Math.hypot(this.vel.x, this.vel.y);
    const ready = timeMs - this.lastThrow >= this.opt.cooldownMs;
    const swing = this.openCount >= this.opt.openFrames && speed >= this.opt.minSpeed;
    const release = justOpened && this.openCount >= 1 && speed >= this.opt.minSpeed * 0.5;
    if (!ready || !(swing || release)) return null;

    this.lastThrow = timeMs;
    this.wasClosed = false;
    const s = speed || 1;
    return {
      screen: { x: cx, y: cy },
      swipe: { x: this.vel.x / s, y: this.vel.y / s },
      strength: Math.min(speed / (this.opt.minSpeed * 2), 1.5),
      time: timeMs,
    };
  }

  reset() {
    this.last = null;
    this.openCount = 0;
    this.wasClosed = false;
    this.vel = { x: 0, y: 0 };
  }
}

/** 마우스·터치 대체 입력: 클릭 위치를 같은 이벤트 형식으로 바꾼다 (카메라를 쓸 수 없는 환경) */
export function pointerThrow(clientX: number, clientY: number, rect: { left: number; top: number; width: number; height: number }, timeMs: number): ThrowEvent {
  return {
    screen: { x: (clientX - rect.left) / rect.width, y: (clientY - rect.top) / rect.height },
    swipe: { x: 0, y: -1 },
    strength: 1,
    time: timeMs,
  };
}
