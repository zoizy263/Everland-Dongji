/**
 * 팥 발사 · 충돌 모듈 — 최종 기획 STEP 5
 * 렌더러와 손 인식에 의존하지 않는 순수 계산 모듈이다. 3D 맵(V7)과 손 인식 코드는 나중에 이 모듈에 연결한다.
 * - 좌표계: 오른손 Y-up (Three.js와 같다). 단위는 맵 단위(미터 가정).
 * - throwBeans(): 원점과 방향을 받아 팥 한 줌(여러 알)을 퍼지게 쏜다.
 * - step(dt): 중력·공기 저항·바닥 튕김을 적용하고, 감정 오브젝트(구)와의 충돌을 알린다.
 * dt는 0.05s로 자른다(탭 전환 뒤 순간이동 방지, Kage 원리 노트의 dt 상한).
 */
export type Vec3 = { x: number; y: number; z: number };

export interface Bean {
  p: Vec3;
  v: Vec3;
  age: number;
  /** 회전(렌더러가 팥알을 굴리는 데 쓴다) */
  spin: Vec3;
  alive: boolean;
}

export interface Target {
  id: string;
  center: Vec3;
  radius: number;
}

export interface Hit {
  targetId: string;
  point: Vec3;
  velocity: Vec3;
}

export interface BeanOptions {
  gravity: number; // m/s²
  drag: number; // 1/s
  speed: number; // 초속 기본값
  spread: number; // 퍼짐 각도(라디안, 원뿔 반각)
  count: number; // 한 줌의 팥 개수
  lifetime: number; // s
  groundY: number;
  restitution: number;
  maxBeans: number; // 성능 상한
}

export const DEFAULT_BEAN_OPTIONS: BeanOptions = {
  gravity: 9.8,
  drag: 0.35,
  speed: 14,
  spread: 0.16,
  count: 14,
  lifetime: 3,
  groundY: 0,
  restitution: 0.25,
  maxBeans: 400,
};

const MAX_DT = 0.05;

function norm(v: Vec3): Vec3 {
  const l = Math.hypot(v.x, v.y, v.z) || 1;
  return { x: v.x / l, y: v.y / l, z: v.z / l };
}

/** dir을 축으로 하는 원뿔 안의 무작위 방향 */
function jitter(dir: Vec3, half: number, rnd: () => number): Vec3 {
  const d = norm(dir);
  // d에 수직인 두 축
  const a = Math.abs(d.y) < 0.9 ? { x: 0, y: 1, z: 0 } : { x: 1, y: 0, z: 0 };
  const u = norm({ x: a.y * d.z - a.z * d.y, y: a.z * d.x - a.x * d.z, z: a.x * d.y - a.y * d.x });
  const w = { x: d.y * u.z - d.z * u.y, y: d.z * u.x - d.x * u.z, z: d.x * u.y - d.y * u.x };
  const theta = Math.sqrt(rnd()) * half;
  const phi = rnd() * Math.PI * 2;
  const s = Math.sin(theta);
  const c = Math.cos(theta);
  return norm({
    x: d.x * c + (u.x * Math.cos(phi) + w.x * Math.sin(phi)) * s,
    y: d.y * c + (u.y * Math.cos(phi) + w.y * Math.sin(phi)) * s,
    z: d.z * c + (u.z * Math.cos(phi) + w.z * Math.sin(phi)) * s,
  });
}

/** 선분 p0→p1이 구와 만나는지 (빠른 팥이 얇은 안개를 뚫고 지나가는 것을 막는다) */
export function segmentHitsSphere(p0: Vec3, p1: Vec3, c: Vec3, r: number): boolean {
  const dx = p1.x - p0.x, dy = p1.y - p0.y, dz = p1.z - p0.z;
  const fx = p0.x - c.x, fy = p0.y - c.y, fz = p0.z - c.z;
  const a = dx * dx + dy * dy + dz * dz;
  const b = 2 * (fx * dx + fy * dy + fz * dz);
  const cc = fx * fx + fy * fy + fz * fz - r * r;
  if (cc <= 0) return true;
  if (a === 0) return false;
  const disc = b * b - 4 * a * cc;
  if (disc < 0) return false;
  const sq = Math.sqrt(disc);
  const t1 = (-b - sq) / (2 * a);
  const t2 = (-b + sq) / (2 * a);
  return (t1 >= 0 && t1 <= 1) || (t2 >= 0 && t2 <= 1);
}

export class BeanSystem {
  readonly beans: Bean[] = [];
  private opt: BeanOptions;
  private rnd: () => number;

  constructor(opt: Partial<BeanOptions> = {}, rnd: () => number = Math.random) {
    this.opt = { ...DEFAULT_BEAN_OPTIONS, ...opt };
    this.rnd = rnd;
  }

  /** 팥 한 줌을 던진다. strength(0–1)는 손을 휘두른 세기다. */
  throwBeans(origin: Vec3, direction: Vec3, strength = 1): Bean[] {
    const { count, speed, spread, maxBeans } = this.opt;
    const k = Math.min(Math.max(strength, 0.3), 1.5);
    const made: Bean[] = [];
    for (let i = 0; i < count; i++) {
      const d = jitter(direction, spread, this.rnd);
      const s = speed * k * (0.85 + this.rnd() * 0.3);
      const b: Bean = {
        p: { ...origin },
        v: { x: d.x * s, y: d.y * s, z: d.z * s },
        age: 0,
        spin: { x: this.rnd() * 20 - 10, y: this.rnd() * 20 - 10, z: this.rnd() * 20 - 10 },
        alive: true,
      };
      this.beans.push(b);
      made.push(b);
    }
    // 오래된 팥부터 버린다
    if (this.beans.length > maxBeans) this.beans.splice(0, this.beans.length - maxBeans);
    return made;
  }

  /** 한 프레임 진행. 충돌한 팥은 사라지고 Hit으로 돌아온다. 한 팥은 한 번만 맞는다. */
  step(dtRaw: number, targets: readonly Target[]): Hit[] {
    const dt = Math.min(Math.max(dtRaw, 0), MAX_DT);
    const { gravity, drag, lifetime, groundY, restitution } = this.opt;
    const hits: Hit[] = [];
    const damp = Math.exp(-drag * dt);
    for (const b of this.beans) {
      if (!b.alive) continue;
      const p0 = { ...b.p };
      b.v.y -= gravity * dt;
      b.v.x *= damp; b.v.y *= damp; b.v.z *= damp;
      b.p.x += b.v.x * dt; b.p.y += b.v.y * dt; b.p.z += b.v.z * dt;
      b.age += dt;
      for (const t of targets) {
        if (segmentHitsSphere(p0, b.p, t.center, t.radius)) {
          hits.push({ targetId: t.id, point: { ...b.p }, velocity: { ...b.v } });
          b.alive = false;
          break;
        }
      }
      if (!b.alive) continue;
      if (b.p.y < groundY) {
        b.p.y = groundY;
        b.v.y = -b.v.y * restitution;
        b.v.x *= 0.6; b.v.z *= 0.6;
      }
      if (b.age > lifetime) b.alive = false;
    }
    // 죽은 팥 정리 (제자리 압축)
    let w = 0;
    for (const b of this.beans) if (b.alive) this.beans[w++] = b;
    this.beans.length = w;
    return hits;
  }

  clear() {
    this.beans.length = 0;
  }
}
