/**
 * 3D 액막이 체험 실행 — 최종 기획 STEP 3–7
 * 입장(모든 조명 켜짐) → 시작 5초 뒤 V7 darken()으로 구역별 소등 → setEmotions()로 감정 안개 배치
 * → 손동작(웹캠) 또는 클릭·스페이스로 팥을 던짐 → 3D 공간에서 충돌 → 감정이 흩어지면 removeEmotion()으로 구역 점등
 * → 모두 사라지면 V7이 전체 점등 + everland:complete → 매직트리로.
 *
 * V7 API는 v7/README.txt와 src/v7/main.js에서 확인한 그대로 쓴다:
 *   everlandLighting.darken() / setAll(on) / setZone(0–3, on)
 *   everlandMap.setEmotions(string[]) (최대 4개, id = 순서) / removeEmotion(id) / getEmotions() / getMarkerObject(id)
 * 렌더 루프는 V7의 것 하나뿐이다. 이 파일은 V7이 프레임마다 부르는 onFrame에서 갱신한다.
 * 2026-12-18 최종 수정 6절:
 * - 액막이를 마치면(또는 매직트리로 건너뛰면) 적었던 부정적인 감정을 이 탭에서 지운다(journey.ts completeRitual).
 * - 뒤로 가기 캐시(bfcache)로 돌아오면 안개·팥·조명·위치·진행이 남지 않도록 페이지를 새로 읽는다.
 * - 끝나면 메인의 매직트리 단계(/#ch05)로 돌아간다.
 */
import * as THREE from 'three';
import '../v7/main.js';
import { clearEmotions, loadEmotions, markRemoved } from './emotions';
import { completeRitual } from '../scripts/journey';
import { BeanSystem, type Target } from './beans';
import { ThrowDetector, pointerThrow, type ThrowEvent } from './gesture';
import { ClearingController, type EmotionSlot } from './clearing';
import { startHandTracking, type HandTracker } from './hands';

interface V7Emotion { id: number; value: string; zone: number; done: boolean; position: [number, number, number] }
interface V7Map {
  setEmotions(values: string[]): void;
  removeEmotion(id: number): boolean;
  getEmotions(): V7Emotion[];
  getMarkerObject(id: number): THREE.Group | undefined;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  renderer: THREE.WebGLRenderer;
  onFrame?: (dt: number, now: number) => void;
}
interface V7Lighting { darken(): void; setAll(on: boolean): void; setZone(i: number, on: boolean): void }
declare global {
  interface Window { everlandMap: V7Map; everlandLighting: V7Lighting }
}

const DARKEN_AFTER = 5000; // 최종 기획 STEP 3: 약 5초 후 소등
const V7_DARKEN_SPAN = 2400; // V7 darken(): 구역마다 800ms 간격, 2400ms에 끝
const MAX_EMOTIONS = 4; // V7 setEmotions()의 상한
const HITS_TO_CLEAR = 5;
const TO_TREE = '/#ch05';

const map = window.everlandMap;
const lighting = window.everlandLighting;
const { scene, camera, renderer } = map;
const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const $ = <T extends Element>(sel: string) => document.querySelector<T>(sel)!;
const intro = $<HTMLElement>('[data-exp-intro]');
const hud = $<HTMLElement>('[data-exp-hud]');
const labels = $<HTMLElement>('[data-exp-labels]');
const remainingEn = $<HTMLElement>('[data-exp-remaining] [lang=en]');
const remainingKo = $<HTMLElement>('[data-exp-remaining] [lang=ko]');
const notice = $<HTMLElement>('[data-exp-notice]');
const done = $<HTMLElement>('[data-exp-done]');
const video = $<HTMLVideoElement>('[data-exp-video]');
const handDot = $<HTMLElement>('[data-exp-hand]');
const music = $<HTMLAudioElement>('[data-exp-music]');
const musicBtn = $<HTMLButtonElement>('[data-exp-music-toggle]');
const camBtn = $<HTMLButtonElement>('[data-exp-camera-toggle]');

renderer.domElement.setAttribute('aria-hidden', 'true');
renderer.domElement.classList.add('v7-canvas');

/* ---------- 상태 ---------- */
type Phase = 'intro' | 'lit' | 'hunt' | 'complete';
let phase: Phase = 'intro';
const stored = loadEmotions().slice(0, MAX_EMOTIONS);
let clearing: ClearingController | null = null;
let hands: HandTracker | null = null;
const detector = new ThrowDetector();
const beans = new BeanSystem({ speed: 24, spread: 0.14, count: 12, lifetime: 3.2, groundY: 0.02 });
const dissolving = new Map<string, number>(); // id → 흩어지기 시작한 시각
const indexOf = (id: string) => Number(id.slice(1)) - 1; // 'e1' → V7 id 0

/* ---------- 팥 (붉은 입체 팥알, InstancedMesh 하나) ---------- */
const beanGeo = new THREE.SphereGeometry(0.075, 12, 9);
beanGeo.scale(1, 0.78, 0.7);
const beanMat = new THREE.MeshStandardMaterial({ color: 0x8e2b24, roughness: 0.38, metalness: 0.05, emissive: 0x2a0806, emissiveIntensity: 1 });
const beanMesh = new THREE.InstancedMesh(beanGeo, beanMat, 400);
beanMesh.count = 0;
beanMesh.frustumCulled = false;
scene.add(beanMesh);
const m4 = new THREE.Matrix4();
const q = new THREE.Quaternion();
const eul = new THREE.Euler();
const one = new THREE.Vector3(1, 1, 1);
const tmp = new THREE.Vector3();

/* ---------- 타격 불꽃 (가산 혼합 점, 수명에 따라 어두워짐) ---------- */
const SPARKS = 360;
const sparkPos = new Float32Array(SPARKS * 3);
const sparkCol = new Float32Array(SPARKS * 3);
const sparkVel = new Float32Array(SPARKS * 3);
const sparkLife = new Float32Array(SPARKS);
let sparkHead = 0;
const sparkGeo = new THREE.BufferGeometry();
sparkGeo.setAttribute('position', new THREE.BufferAttribute(sparkPos, 3));
sparkGeo.setAttribute('color', new THREE.BufferAttribute(sparkCol, 3));
const sparks = new THREE.Points(
  sparkGeo,
  new THREE.PointsMaterial({ size: 0.11, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }),
);
sparks.frustumCulled = false;
scene.add(sparks);

function burst(p: { x: number; y: number; z: number }, n: number, color: THREE.Color) {
  for (let i = 0; i < n; i++) {
    const k = sparkHead;
    sparkHead = (sparkHead + 1) % SPARKS;
    sparkPos[k * 3] = p.x; sparkPos[k * 3 + 1] = p.y; sparkPos[k * 3 + 2] = p.z;
    const a = Math.random() * Math.PI * 2;
    const b = Math.random() * Math.PI - Math.PI / 2;
    const s = 1.2 + Math.random() * 2.4;
    sparkVel[k * 3] = Math.cos(a) * Math.cos(b) * s;
    sparkVel[k * 3 + 1] = Math.sin(b) * s + 1.2;
    sparkVel[k * 3 + 2] = Math.sin(a) * Math.cos(b) * s;
    sparkLife[k] = 0.55 + Math.random() * 0.4;
    sparkCol[k * 3] = color.r; sparkCol[k * 3 + 1] = color.g; sparkCol[k * 3 + 2] = color.b;
  }
}
const GOLD = new THREE.Color(0xffc978);
const RED = new THREE.Color(0xc4574b);

/* ---------- 감정 글자 (사이트 글꼴, 3D 위치를 화면에 투영) ---------- */
const labelEls = new Map<string, HTMLElement>();
function buildLabels() {
  labels.replaceChildren();
  labelEls.clear();
  for (const slot of clearing?.slots ?? []) {
    const el = document.createElement('p');
    el.className = 'emotion-label';
    el.textContent = slot.text;
    labels.append(el);
    labelEls.set(slot.id, el);
  }
}

function updateLabels() {
  for (const [id, el] of labelEls) {
    const group = map.getMarkerObject(indexOf(id));
    const gone = clearing?.isRemoved(id) && !dissolving.has(id);
    if (!group || gone || !group.visible) {
      el.style.opacity = '0';
      continue;
    }
    tmp.copy(group.position);
    tmp.y += 1.45 * group.scale.y;
    const dist = camera.position.distanceTo(group.position);
    tmp.project(camera);
    if (tmp.z > 1 || Math.abs(tmp.x) > 1.3 || Math.abs(tmp.y) > 1.3) {
      el.style.opacity = '0';
      continue;
    }
    const x = (tmp.x + 1) * 0.5 * innerWidth;
    const y = (1 - tmp.y) * 0.5 * innerHeight;
    const fade = dissolving.has(id) ? Math.max(0, 1 - (performance.now() - dissolving.get(id)!) / 700) : 1;
    // 먼 안개의 글자는 앞의 글자와 겹치므로 가까이 갈수록 나타나게 한다(45 이후 0)
    const near = dist > 45 ? 0 : Math.min(1, Math.max(0.35, 1.25 - dist / 40));
    el.style.opacity = String(near * fade);
    el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%)`;
  }
}

/* ---------- 감정 안개: 맞을수록 작아지고 옅어진다, 마지막엔 흩어진다 ---------- */
const baseOpacity = new WeakMap<THREE.Object3D, number>();
const basePos = new WeakMap<THREE.Object3D, THREE.Vector3>();
function styleFog(id: string, now: number) {
  const group = map.getMarkerObject(indexOf(id));
  if (!group) return;
  const started = dissolving.get(id);
  const d = clearing!.dissolve(id);
  let scale = 1 - 0.32 * Math.min(d, 0.99);
  let alpha = 1 - 0.45 * Math.min(d, 0.99);
  let spread = 1;
  if (started !== undefined) {
    const t = Math.min((now - started) / (reduce ? 300 : 1200), 1);
    const e = 1 - Math.pow(1 - t, 3);
    scale = (1 - 0.32) + e * (reduce ? 0 : 1.1);
    alpha = (1 - 0.45) * (1 - e);
    spread = 1 + e * (reduce ? 0 : 2.2);
    if (t >= 1) {
      dissolving.delete(id);
      map.removeEmotion(indexOf(id)); // V7: 안개를 숨기고, 구역의 감정이 모두 사라지면 그 구역을 켠다
      markRemoved(id);
    }
  }
  group.scale.setScalar(scale);
  for (const o of group.children as THREE.Sprite[]) {
    if (!baseOpacity.has(o)) {
      baseOpacity.set(o, o.material.opacity);
      basePos.set(o, o.position.clone());
    }
    o.material.opacity = baseOpacity.get(o)! * alpha;
    o.position.copy(basePos.get(o)!).multiplyScalar(spread);
  }
}

/* ---------- 남은 감정 표시 ---------- */
function updateRemaining() {
  const n = clearing?.remaining ?? 0;
  remainingEn.textContent = n === 0 ? 'The light is back' : `${n} ${n === 1 ? 'memory' : 'memories'} left in the dark`;
  remainingKo.textContent = n === 0 ? '빛이 돌아왔습니다' : `어둠 속에 남은 기억 ${n}개`;
}

/* ---------- 던지기 ---------- */
const raycaster = new THREE.Raycaster();
const ndc = new THREE.Vector2();
const right = new THREE.Vector3();
let lastThrow = 0;
function throwAt(ev: ThrowEvent) {
  if (phase !== 'hunt') return;
  if (ev.time - lastThrow < 220) return; // 연속 발사 방지 (손 인식은 ThrowDetector가 450ms 쿨다운을 따로 건다)
  lastThrow = ev.time;
  ndc.set(ev.screen.x * 2 - 1, -(ev.screen.y * 2 - 1));
  raycaster.setFromCamera(ndc, camera);
  const dir = raycaster.ray.direction.clone();
  right.crossVectors(dir, camera.up).normalize();
  dir.addScaledVector(right, ev.swipe.x * 0.08);
  dir.y += 0.07; // 중력으로 떨어지는 만큼 살짝 위로
  const origin = camera.position.clone().addScaledVector(dir, 0.7);
  origin.y -= 0.3;
  beans.throwBeans(origin, dir, Math.max(0.8, ev.strength));
}

// 마우스·터치 대체 입력: 드래그(V7 시점 회전)와 구분해 짧은 클릭만 던지기로 본다
let down: { x: number; y: number; t: number } | null = null;
renderer.domElement.addEventListener('pointerdown', (e) => {
  down = { x: e.clientX, y: e.clientY, t: performance.now() };
});
renderer.domElement.addEventListener('pointerup', (e) => {
  if (!down) return;
  const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y);
  const quick = performance.now() - down.t < 450;
  down = null;
  if (moved < 6 && quick) throwAt(pointerThrow(e.clientX, e.clientY, renderer.domElement.getBoundingClientRect(), performance.now()));
});
// 키보드 대체 입력: 스페이스로 화면 가운데에 던진다 (이동은 V7의 WASD)
window.addEventListener('keydown', (e) => {
  if (e.code !== 'Space' || phase !== 'hunt') return;
  if ((e.target as Element).closest('button, a, input')) return;
  e.preventDefault();
  throwAt({ screen: { x: 0.5, y: 0.5 }, swipe: { x: 0, y: 0 }, strength: 1, time: performance.now() });
});

/* ---------- 프레임 (V7 렌더 루프 안에서 불린다) ---------- */
const targets: Target[] = [];
map.onFrame = (dt, now) => {
  // 손 인식
  if (hands && phase === 'hunt') {
    const lm = hands.detect(now);
    if (lm !== undefined) {
      if (lm) {
        const cx = 1 - lm[9].x;
        handDot.hidden = false;
        handDot.style.transform = `translate(${(cx * innerWidth).toFixed(1)}px, ${(lm[9].y * innerHeight).toFixed(1)}px)`;
      } else handDot.hidden = true;
      const ev = detector.update(lm, now);
      if (ev) throwAt(ev);
    }
  }

  // 충돌 대상: 아직 남은 감정 안개
  targets.length = 0;
  if (clearing) {
    for (const slot of clearing.slots) {
      if (clearing.isRemoved(slot.id)) continue;
      const g = map.getMarkerObject(indexOf(slot.id));
      if (g) targets.push({ id: slot.id, center: g.position, radius: 1.25 * g.scale.x });
    }
  }
  const hits = beans.step(dt, targets);
  for (const h of hits) {
    burst(h.point, 8, RED);
    burst(h.point, 6, GOLD);
    clearing?.hit(h.targetId);
  }

  // 팥 그리기
  beanMesh.count = beans.beans.length;
  beans.beans.forEach((b, i) => {
    eul.set(b.spin.x * b.age, b.spin.y * b.age, b.spin.z * b.age);
    q.setFromEuler(eul);
    m4.compose(tmp.set(b.p.x, b.p.y, b.p.z), q, one);
    beanMesh.setMatrixAt(i, m4);
  });
  beanMesh.instanceMatrix.needsUpdate = true;

  // 불꽃
  for (let k = 0; k < SPARKS; k++) {
    if (sparkLife[k] <= 0) continue;
    sparkLife[k] -= dt;
    const f = Math.max(sparkLife[k], 0) / 0.95;
    sparkVel[k * 3 + 1] -= 3.5 * dt;
    sparkPos[k * 3] += sparkVel[k * 3] * dt;
    sparkPos[k * 3 + 1] += sparkVel[k * 3 + 1] * dt;
    sparkPos[k * 3 + 2] += sparkVel[k * 3 + 2] * dt;
    sparkCol[k * 3] *= 0.9 + 0.1 * f; sparkCol[k * 3 + 1] *= 0.9 + 0.1 * f; sparkCol[k * 3 + 2] *= 0.9 + 0.1 * f;
    if (sparkLife[k] <= 0) sparkCol[k * 3] = sparkCol[k * 3 + 1] = sparkCol[k * 3 + 2] = 0;
  }
  sparkGeo.attributes.position.needsUpdate = true;
  sparkGeo.attributes.color.needsUpdate = true;

  if (clearing) for (const slot of clearing.slots) if (!clearing.isRemoved(slot.id) || dissolving.has(slot.id)) styleFog(slot.id, now);
  updateLabels();
};

/* ---------- 흐름 ---------- */
function beginHunt() {
  lighting.darken();
  const texts = stored.map((e) => e.text);
  map.setEmotions(texts);
  const v7 = map.getEmotions();
  const slots: EmotionSlot[] = stored.map((e, i) => ({ id: `e${i + 1}`, text: e.text, zone: String(v7[i]?.zone ?? i) }));
  clearing = new ClearingController(
    slots,
    {
      lightZone: (z) => lighting.setZone(Number(z), true),
      lightAll: () => lighting.setAll(true),
    },
    {
      onDamage: () => updateRemaining(),
      onRemoved: (id) => {
        dissolving.set(id, performance.now());
        const g = map.getMarkerObject(indexOf(id));
        if (g) burst(g.position, 40, GOLD);
        updateRemaining();
      },
      onComplete: () => window.setTimeout(finish, 1600),
    },
    HITS_TO_CLEAR,
  );
  buildLabels();
  // 재진입: 이미 걷어 낸 감정은 바로 지운다(구역 조명도 켠다)
  stored.forEach((e, i) => {
    if (e.removed) {
      clearing!.restore([{ ...e, id: `e${i + 1}` }]);
      map.removeEmotion(i);
    }
  });
  updateRemaining();
  hud.hidden = false;
  phase = 'hunt';
  if (slots.length === 0) {
    // 입력을 건너뛴 경우: 감정을 만들어 내지 않는다. 어둠을 잠시 보여 준 뒤 다시 밝힌다
    window.setTimeout(() => clearing!.begin(), V7_DARKEN_SPAN + 2600);
  }
}

let finished = false;
function finish() {
  if (finished) return;
  finished = true;
  phase = 'complete';
  completeRitual(); // 부정적인 감정은 여기서 지운다(공용 저장소에는 처음부터 보내지 않았다)
  lighting.setAll(true);
  hands?.stop();
  hands = null;
  handDot.hidden = true;
  camBtn.hidden = true;
  done.hidden = false;
  done.querySelector<HTMLElement>('a')?.focus({ preventScroll: true });
  if (!music.paused) music.volume = 0.6;
  window.setTimeout(() => {
    if (document.visibilityState === 'visible') location.assign(TO_TREE);
  }, 12000);
}

async function useCamera() {
  notice.hidden = true;
  camBtn.disabled = true;
  try {
    hands = await startHandTracking(video);
    video.parentElement!.hidden = false;
    camBtn.hidden = true;
  } catch (err) {
    hands = null;
    notice.hidden = false;
    camBtn.disabled = false;
    camBtn.hidden = false;
    console.warn('[everland] 손 인식을 쓸 수 없어 클릭 입력으로 진행합니다.', err);
  }
}

function start(withCamera: boolean) {
  if (phase !== 'intro') return;
  phase = 'lit';
  intro.hidden = true;
  music.volume = 0.35;
  music.play().then(
    () => musicBtn.setAttribute('aria-pressed', 'true'),
    () => musicBtn.setAttribute('aria-pressed', 'false'),
  );
  if (withCamera) void useCamera();
  else camBtn.hidden = false;
  window.setTimeout(beginHunt, DARKEN_AFTER);
  renderer.domElement.focus?.();
}

$<HTMLButtonElement>('[data-start-camera]').addEventListener('click', () => start(true));
$<HTMLButtonElement>('[data-start-mouse]').addEventListener('click', () => start(false));
camBtn.addEventListener('click', () => void useCamera());
musicBtn.addEventListener('click', () => {
  if (music.paused) {
    void music.play();
    musicBtn.setAttribute('aria-pressed', 'true');
  } else {
    music.pause();
    musicBtn.setAttribute('aria-pressed', 'false');
  }
});
window.addEventListener('everland:complete', () => window.setTimeout(finish, 1600));
window.addEventListener('pagehide', () => {
  hands?.stop();
  music.pause();
});
document.documentElement.dataset.v7 = 'ready';

// 매직트리로 건너뛰어도 적었던 감정은 남기지 않는다
document.querySelectorAll<HTMLAnchorElement>('[data-exp-skip]').forEach((a) =>
  a.addEventListener('click', () => {
    hands?.stop();
    clearEmotions();
  }),
);
// 뒤로 가기로 다시 들어오면 이전 진행(안개, 팥, 조명, 이동 위치)을 이어 보이지 않고 처음부터 시작한다
window.addEventListener('pageshow', (e) => {
  if (e.persisted) location.reload();
});
