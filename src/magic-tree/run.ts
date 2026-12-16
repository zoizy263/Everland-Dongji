/**
 * 매직트리 광장 (V6) 실행 — 2026-12-17 수정 요청 STEP 9–10, 5–7절
 * - V6 맵(src/v6/main.js)은 그대로 두고, window.everlandTree 훅으로 오너먼트만 사이트가 만든다.
 * - 오너먼트: 사용자 디자인 5종 이미지를 3D 스프라이트로, 잎 덩어리 아래 면의 매다는 점에 짧은 줄로 매단다.
 *   자리(slot)와 좌표는 공용 저장소에 저장된 값을 쓴다(src/magic-tree/layout.ts, 2026-12-18 최종 수정 5절).
 * - 내 오너먼트: 은은하게 맥동하는 빛. 마우스를 올린 오너먼트: 잠깐 밝아진다. 축소 모션에서는 맥동 없이 고정된 빛.
 * - 클릭·탭: 사이트 디자인의 소원 보기 창. 신고하면 공용 저장소에 기록되고, 여러 번 신고된 소원은 자동으로 숨겨진다.
 * - 소원은 지우지 않고 쌓인다. 한 화면에 60개씩(자리 번호 순), 이전/다음으로 넘겨 본다.
 */
import * as THREE from 'three';
import { createStore, mineIds, type Wish } from './store';
import { ORNAMENT_H, ORNAMENT_W, PER_PAGE, ornamentCenter, pageCount, pageItems, pageOfSlot } from './layout';

type Group = THREE.Group & { userData: { wish: string; id: string; design: number; mine: boolean; halo: THREE.Sprite; sprite: THREE.Sprite; hover: number } };
declare global {
  interface Window {
    everlandTree?: {
      perPage: number;
      makeOrnament(w: Wish, i: number): THREE.Object3D;
      onPick(o: THREE.Object3D | null): void;
      onFrame(dt: number): void;
    };
    setMagicTreeWishes?: (items: Wish[]) => void;
    magicTreeScene?: { scene: THREE.Scene; camera: THREE.PerspectiveCamera; renderer: THREE.WebGLRenderer; targets: THREE.Object3D[] };
  }
}

const $ = <T extends Element>(s: string) => document.querySelector<T>(s)!;
const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
const fine = window.matchMedia('(hover: hover) and (pointer: fine)');
const store = createStore();
const params = new URLSearchParams(location.search);
const mine = mineIds();
const arrived = params.get('mine');
if (arrived) mine.add(arrived);

const loading = $<HTMLElement>('[data-mt-loading]');
const countEn = $<HTMLElement>('[data-mt-count] [lang=en]');
const countKo = $<HTMLElement>('[data-mt-count] [lang=ko]');
const pager = $<HTMLElement>('[data-mt-pager]');
const pageLabel = $<HTMLElement>('[data-mt-page]');
const prevBtn = $<HTMLButtonElement>('[data-mt-prev]');
const nextBtn = $<HTMLButtonElement>('[data-mt-next]');
const findBtn = $<HTMLButtonElement>('[data-mt-find]');
const localNote = $<HTMLElement>('[data-mt-local]');
const errorNote = $<HTMLElement>('[data-mt-error]');
const retryBtn = $<HTMLButtonElement>('[data-mt-retry]');
const toast = $<HTMLElement>('[data-mt-toast]');
const list = $<HTMLUListElement>('[data-mt-list]');
const dialog = $<HTMLDialogElement>('[data-mt-dialog]');
const dImg = $<HTMLImageElement>('[data-mt-d-img]');
const dText = $<HTMLElement>('[data-mt-d-text]');
const dMeta = $<HTMLElement>('[data-mt-d-meta]');
const dMine = $<HTMLElement>('[data-mt-d-mine]');
const reportBtn = $<HTMLButtonElement>('[data-mt-report]');
const reportBox = $<HTMLElement>('[data-mt-report-box]');
const reportYes = $<HTMLButtonElement>('[data-mt-report-yes]');
const reportNo = $<HTMLButtonElement>('[data-mt-report-no]');
const reportDone = $<HTMLElement>('[data-mt-report-done]');

if (store.mode === 'local') localNote.hidden = false;

/* ---------- 재료: 오너먼트 이미지, 빛무리, 줄 ---------- */
const loader = new THREE.TextureLoader();
const textures = [1, 2, 3, 4, 5].map((n) => {
  const t = loader.load(`/images/final/ornament-${n}-320.webp`);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
});
const haloTex = (() => {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, 'rgba(255,226,160,0.9)');
  grad.addColorStop(0.35, 'rgba(255,214,140,0.35)');
  grad.addColorStop(1, 'rgba(255,214,140,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
})();
const stringMat = new THREE.LineBasicMaterial({ color: 0xd9b46a, transparent: true, opacity: 0.85 });
const noRaycast = () => {};

let shown: Group[] = [];

function makeOrnament(w: Wish): THREE.Object3D {
  const c = ornamentCenter(w);
  const g = new THREE.Group() as Group;
  g.position.set(c.x, c.y, c.z);
  const isMine = mine.has(w.id);

  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 }));
  halo.scale.set(ORNAMENT_W * 3.2, ORNAMENT_W * 3.2, 1);
  halo.position.y = -0.05;
  halo.raycast = noRaycast;

  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: textures[w.design - 1] ?? textures[0], transparent: true, alphaTest: 0.35, toneMapped: false }));
  sprite.scale.set(ORNAMENT_W, ORNAMENT_H, 1);

  const geo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, ORNAMENT_H / 2 - 0.02, 0), new THREE.Vector3(0, c.top - c.y + 0.12, 0)]);
  const string = new THREE.Line(geo, stringMat);
  string.raycast = noRaycast;

  g.add(halo, string, sprite);
  g.userData = { wish: w.text || ' ', id: w.id, design: w.design, mine: isMine, halo, sprite, hover: 0 };
  shown.push(g);
  return g;
}

/* ---------- 보기 창 ---------- */
let returnFocus: HTMLElement | null = null;
let openId: string | null = null;
function openWish(id: string, from?: HTMLElement) {
  const w = wishes.find((x) => x.id === id);
  if (!w) return;
  openId = id;
  returnFocus = from ?? null;
  dImg.src = `/images/final/ornament-${w.design}-320.webp`;
  dImg.alt = `Ornament design ${w.design}`;
  dText.textContent = w.text;
  const d = new Date(w.created_at);
  dMeta.textContent = Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString('en-GB', { year: 'numeric', month: 'long', day: 'numeric' });
  dMine.hidden = !mine.has(id);
  reportBtn.hidden = false;
  reportBox.hidden = true;
  reportDone.hidden = true;
  if (!dialog.open) dialog.showModal();
}
dialog.addEventListener('close', () => {
  openId = null;
  returnFocus?.focus({ preventScroll: true });
  returnFocus = null;
});
// 바깥(배경)을 누르면 닫는다. 단 누르기 시작한 곳도 배경이어야 한다:
// 터치에서는 오너먼트를 탭한 손가락의 click이 방금 열린 창의 배경에 떨어져 바로 닫혀 버렸다(2026-12-18 수정)
let pressedBackdrop = false;
dialog.addEventListener('pointerdown', (e) => {
  pressedBackdrop = e.target === dialog;
});
dialog.addEventListener('click', (e) => {
  if (e.target === dialog && pressedBackdrop) dialog.close();
  pressedBackdrop = false;
});
$<HTMLButtonElement>('[data-mt-close]').addEventListener('click', () => dialog.close());
reportBtn.addEventListener('click', () => {
  reportBtn.hidden = true;
  reportBox.hidden = false;
  reportNo.focus();
});
reportNo.addEventListener('click', () => {
  reportBox.hidden = true;
  reportBtn.hidden = false;
  reportBtn.focus();
});
reportYes.addEventListener('click', async () => {
  if (!openId) return;
  reportYes.disabled = true;
  try {
    await store.report(openId);
    reportBox.hidden = true;
    reportDone.hidden = false;
    reportDone.textContent = 'Thank you. Your report was sent. Wishes reported by several visitors are hidden until reviewed.';
    if (store.mode === 'local') void refresh(true);
  } catch {
    reportDone.hidden = false;
    reportDone.textContent = 'The report could not be sent. Check your connection and try again.';
  } finally {
    reportYes.disabled = false;
  }
});

/* ---------- 마우스 올림 ---------- */
let hovered: Group | null = null;
const ray = new THREE.Raycaster();
const ndc = new THREE.Vector2();
let pointer: { x: number; y: number } | null = null;
let hoverQueued = false;
function updateHover() {
  hoverQueued = false;
  const s = window.magicTreeScene;
  if (!s || !pointer) return;
  ndc.set((pointer.x / innerWidth) * 2 - 1, 1 - (pointer.y / innerHeight) * 2);
  ray.setFromCamera(ndc, s.camera);
  const hit = ray.intersectObjects(s.targets, true)[0];
  let o: THREE.Object3D | null = hit?.object ?? null;
  while (o && !(o as Group).userData?.id) o = o.parent;
  hovered = (o as Group) ?? null;
  s.renderer.domElement.style.cursor = hovered ? 'pointer' : '';
}

/* ---------- 프레임 ---------- */
let t = 0;
function onFrame(dt: number) {
  t += dt;
  for (const g of shown) {
    const u = g.userData;
    const target = g === hovered ? 1 : 0;
    u.hover += (target - u.hover) * (1 - Math.exp(-dt * 10));
    const pulse = u.mine ? (reduce.matches ? 0.6 : 0.42 + 0.22 * Math.sin(t * 2.2)) : 0;
    (u.halo.material as THREE.SpriteMaterial).opacity = Math.min(1, pulse + u.hover * 0.65);
    // 톤 매핑을 끈 원래 색(0.92)에서, 마우스를 올리거나 내 오너먼트면 조금 밝힌다
    const b = 0.92 + u.hover * 0.3 + (u.mine ? 0.1 : 0);
    (u.sprite.material as THREE.SpriteMaterial).color.setScalar(b);
  }
}

window.everlandTree = {
  perPage: PER_PAGE,
  makeOrnament,
  onPick(o) {
    if (!o) return;
    const id = (o as Group).userData?.id;
    if (id) openWish(id);
  },
  onFrame,
};

/* ---------- 소원 목록과 페이지 ---------- */
let wishes: Wish[] = [];
let page = 0;

function render() {
  const pages = pageCount(wishes);
  page = Math.min(page, pages - 1);
  const items = pageItems(wishes, page);
  // 지난 화면의 오너먼트 자원을 돌려준다(이미지 텍스처는 함께 쓰므로 두고 재질·선만)
  for (const g of shown) {
    g.traverse((o) => {
      if (o instanceof THREE.Line) o.geometry.dispose();
      if (o instanceof THREE.Sprite) o.material.dispose();
    });
  }
  shown = [];
  hovered = null;
  window.setMagicTreeWishes?.(items);

  const n = wishes.length;
  countEn.textContent = n === 1 ? '1 wish on the tree' : `${n} wishes on the tree`;
  countKo.textContent = `나무에 걸린 소원 ${n}개`;
  pager.hidden = pages < 2;
  pageLabel.textContent = `Tree ${page + 1} / ${pages}`;
  prevBtn.disabled = page === 0;
  nextBtn.disabled = page >= pages - 1;
  const myWish = wishes.find((w) => mine.has(w.id));
  findBtn.hidden = !myWish || pageOfSlot(myWish.slot) === page;

  // 키보드·스크린리더: 이 화면의 오너먼트를 버튼으로도 제공한다
  list.replaceChildren(
    ...items.map((w, i) => {
      const li = document.createElement('li');
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'kbd-ornament';
      b.textContent = `Ornament ${w.slot + 1}${mine.has(w.id) ? ' (yours)' : ''}: read the wish`;
      b.addEventListener('click', () => openWish(w.id, b));
      b.addEventListener('focus', () => (hovered = shown[i] ?? null));
      b.addEventListener('blur', () => (hovered = null));
      li.append(b);
      return li;
    }),
  );
}

prevBtn.addEventListener('click', () => {
  page -= 1;
  render();
});
nextBtn.addEventListener('click', () => {
  page += 1;
  render();
});
findBtn.addEventListener('click', () => {
  const w = wishes.find((x) => mine.has(x.id));
  if (w) {
    page = pageOfSlot(w.slot);
    render();
  }
});
retryBtn.addEventListener('click', async () => {
  retryBtn.disabled = true;
  await refresh(wishes.length > 0);
  retryBtn.disabled = false;
});
$<HTMLButtonElement>('[data-mt-toast-close]').addEventListener('click', () => {
  toast.hidden = true;
});

async function refresh(keepPage: boolean) {
  try {
    const next = await store.list();
    errorNote.hidden = true;
    const changed = next.length !== wishes.length || next.some((w, i) => w.id !== wishes[i]?.id);
    if (!changed && keepPage) return;
    const wasLast = page >= pageCount(wishes) - 1;
    wishes = next;
    if (!keepPage) {
      const myWish = arrived ? wishes.find((w) => w.id === arrived) : undefined;
      page = myWish ? pageOfSlot(myWish.slot) : pageCount(wishes) - 1;
    } else if (wasLast) {
      page = pageCount(wishes) - 1; // 마지막 페이지를 보고 있었다면 새 소원이 이어서 걸린다
    }
    render();
  } catch {
    errorNote.hidden = false;
  }
}

/* ---------- 시작 ---------- */
const wishesReady = refresh(false);
try {
  await import('../v6/main.js');
  const canvas = window.magicTreeScene?.renderer.domElement;
  canvas?.classList.add('v6-canvas');
  canvas?.setAttribute('aria-hidden', 'true');
  canvas?.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse' || !fine.matches) return;
    pointer = { x: e.clientX, y: e.clientY };
    if (!hoverQueued) {
      hoverQueued = true;
      requestAnimationFrame(updateHover);
    }
  });
  canvas?.addEventListener('pointerleave', () => {
    pointer = null;
    hovered = null;
  });
  await wishesReady;
  render();
  loading.hidden = true;
  document.documentElement.dataset.v6 = 'ready';
  if (arrived && wishes.some((w) => w.id === arrived)) {
    toast.hidden = false;
    toast.dataset.shown = 'yes';
  }
} catch (err) {
  loading.textContent = 'The Magic Tree could not be drawn on this device. 이 기기에서 매직트리를 그릴 수 없습니다.';
  console.error(err);
}

// 다른 방문객의 새 소원이 쌓인다: 화면을 보고 있는 동안 30초마다 확인
window.setInterval(() => {
  if (document.visibilityState === 'visible' && !dialog.open) void refresh(true);
}, 30000);
