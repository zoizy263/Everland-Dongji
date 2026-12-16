// 매직트리 오너먼트 자리 만들기 (2026-12-18 최종 수정 5절)
// V6 나무의 실제 잎(InstancedMesh)과 가지(TubeGeometry) 위치를 브라우저에서 읽어, 잎 덩어리 바로 아래에
// 오너먼트를 매달 수 있는 지점을 고른다. 결과는 src/magic-tree/anchors.ts와 supabase/schema.sql(표시 구간)에 쓴다.
//
// 실행: npx astro build && npx astro preview --port 4321 --host 127.0.0.1 (다른 터미널)
//       node scripts/tree/make-anchors.mjs [http://127.0.0.1:4321]
//
// 고르는 기준
//  1) 매다는 점 바로 위 0.6 안에 잎이 빽빽하다(잎 덩어리 아래쪽 면) → 가지·잎에 묶인 것처럼 보인다
//  2) 그 아래로 줄과 오너먼트가 들어갈 기둥(반지름 0.3)이 잎·가지와 겹치지 않는다 → 잎에 묻히지 않는다
//  3) 바깥쪽(살짝 위로 기운 방향)으로 잎이 없다 → 나무 바깥과 위에서 보인다
//  4) 나무 기둥에서 4.5 이상 떨어진 바깥 둘레 → 빈 공중이 아니라 나무 실루엣 안쪽 가장자리
//  5) 서로 1.3 이상, 수평으로 0.6 이상 떨어진다 → 겹치지 않는다
//  6) 매다는 점 바로 위(수평 0.6, 높이 -0.2–+0.8)에 잎 중심이 3장 이상 → 잎 가장자리가 아니라 잎 바로 아래
//  7) 광장 시작 카메라(0, 11.8, 27, 아래로 0.19rad)에서 볼 때 이미 고른 오너먼트와 30% 넘게 겹치지 않는다
// V6 나무는 seed=42 난수로 만들어 매번 같은 모양이므로 이 자리도 늘 같다.
import fs from 'node:fs';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');

const BASE = process.argv[2] ?? 'http://127.0.0.1:4321';
const COUNT = 60; // 한 화면(페이지)의 자리 수 = layout.ts PER_PAGE
const C = 0.3; // 격자 크기
const STRING = 0.28; // 줄 길이
const OH = 0.84; // 오너먼트 높이 (layout.ts ORNAMENT_H)

const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
await page.goto(`${BASE}/magic-tree/`);
await page.waitForFunction(() => window.magicTreeScene, null, { timeout: 120000 });
const { leaves, bark } = await page.evaluate(() => {
  const s = window.magicTreeScene.scene;
  let best = null;
  const bark = [];
  s.traverse((o) => {
    if (o.isInstancedMesh && (!best || o.count > best.count)) best = o;
    // 가지: branch()가 만든 관(28×14 분할 → 정점 435개)
    if (o.isMesh && !o.isInstancedMesh && o.geometry.attributes.position.count === 435) bark.push(Array.from(o.geometry.attributes.position.array));
  });
  const a = best.instanceMatrix.array;
  const leaves = [];
  for (let i = 0; i < best.count; i++) {
    const k = i * 16;
    leaves.push([a[k + 12], a[k + 13], a[k + 14], Math.hypot(a[k], a[k + 1], a[k + 2])]);
  }
  return { leaves, bark };
});
await browser.close();

const key = (i, j, k) => `${i},${j},${k}`;
const cell = (v) => Math.floor(v / C);
const leafCells = new Set();
const solid = new Set();
for (const [x, y, z, s] of leaves) {
  const e = s * 0.45; // 잎 한 장의 반 길이(잎 모델 높이 약 1.05 × 크기)
  for (let dx = -e; dx <= e; dx += C) for (let dy = -e; dy <= e; dy += C) for (let dz = -e; dz <= e; dz += C) {
    const kk = key(cell(x + dx), cell(y + dy), cell(z + dz));
    leafCells.add(kk);
    solid.add(kk);
  }
}
for (const arr of bark) {
  // 이웃한 고리의 정점 사이를 채워 가지 표면을 촘촘하게 만든다
  for (let v = 0; v + 15 < arr.length / 3; v++) {
    for (let t = 0; t <= 1; t += 0.25) {
      const x = arr[v * 3] + (arr[(v + 15) * 3] - arr[v * 3]) * t;
      const y = arr[v * 3 + 1] + (arr[(v + 15) * 3 + 1] - arr[v * 3 + 1]) * t;
      const z = arr[v * 3 + 2] + (arr[(v + 15) * 3 + 2] - arr[v * 3 + 2]) * t;
      solid.add(key(cell(x), cell(y), cell(z)));
    }
  }
}
const has = (set, x, y, z) => set.has(key(cell(x), cell(y), cell(z)));
const columnFree = (x, y, z, r) => {
  for (let dx = -r; dx <= r; dx += C / 2) for (let dz = -r; dz <= r; dz += C / 2) if (has(solid, x + dx, y, z + dz)) return false;
  return true;
};

const cands = [];
for (const c of leafCells) {
  const [i, j, k] = c.split(',').map(Number);
  if (leafCells.has(key(i, j - 1, k))) continue; // 잎 덩어리의 아래쪽 면만
  const x = (i + 0.5) * C;
  const z = (k + 0.5) * C;
  const y = j * C; // 매다는 점: 아래쪽 면
  const r0 = Math.hypot(x, z);
  if (r0 < 4.5) continue;
  let ok = true;
  for (let yy = y - 0.05; yy >= y - STRING - OH - 0.1 && ok; yy -= C / 2) ok = columnFree(x, yy, z, 0.3);
  if (!ok) continue;
  let dense = 0;
  for (let dy = 0; dy <= 0.6; dy += C) for (let dx = -C; dx <= C; dx += C) for (let dz = -C; dz <= C; dz += C) if (has(leafCells, x + dx, y + dy + 0.01, z + dz)) dense++;
  if (dense < 6) continue;
  const yc = y - STRING - OH / 2;
  const ux = x / r0;
  const uz = z / r0;
  for (let d = 0.35; d < 12 && ok; d += C / 2) {
    for (const dy of [-0.3, 0, 0.3]) if (has(solid, x + ux * d, yc + dy + d * 0.22, z + uz * d)) { ok = false; break; }
  }
  if (!ok) continue;
  let centers = 0;
  for (const [lx, ly, lz] of leaves) if (Math.abs(lx - x) < 0.6 && Math.abs(lz - z) < 0.6 && Math.hypot(lx - x, lz - z) < 0.6 && ly > y - 0.2 && ly < y + 0.8 && ++centers >= 3) break;
  if (centers < 3) continue;
  cands.push({ x, y, z, a: Math.atan2(z, x), r: r0 });
}

// 앞쪽(+z, 광장 시작 카메라 방향)부터, 바깥 둘레에 가까운 점을 먼저 본다
const front = (p) => Math.abs(Math.atan2(Math.sin(p.a - Math.PI / 2), Math.cos(p.a - Math.PI / 2)));
cands.sort((p, q) => front(p) - front(q) || q.r - p.r);
const picked = [];
// 시작 카메라에서 본 오너먼트 상자 (화면 비율과 무관한 tan 단위)
const PITCH = -0.19;
const CAM = [0, 11.8, 27];
const fwd = [0, Math.sin(PITCH), -Math.cos(PITCH)];
const up = [0, Math.cos(PITCH), Math.sin(PITCH)];
const OW = 0.5;
const box = (p) => {
  const cy = p.y - STRING - OH / 2;
  const d = [p.x - CAM[0], cy - CAM[1], p.z - CAM[2]];
  const zz = d[0] * fwd[0] + d[1] * fwd[1] + d[2] * fwd[2];
  const yy = d[0] * up[0] + d[1] * up[1] + d[2] * up[2];
  return { x: d[0] / zz, y: yy / zz, w: OW / zz, h: OH / zz };
};
const overlap = (P, Q) => {
  const ox = Math.max(0, Math.min(P.x + P.w / 2, Q.x + Q.w / 2) - Math.max(P.x - P.w / 2, Q.x - Q.w / 2));
  const oy = Math.max(0, Math.min(P.y + P.h / 2, Q.y + Q.h / 2) - Math.max(P.y - P.h / 2, Q.y - Q.h / 2));
  return (ox * oy) / Math.min(P.w * P.h, Q.w * Q.h);
};
const farEnough = (p) =>
  picked.every((q) => Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z) >= 1.3 && Math.hypot(p.x - q.x, p.z - q.z) >= 0.6 && overlap(box(p), box(q)) <= 0.3);
// 둘레를 고르게: 각도 구간을 돌아가며 하나씩 뽑는다
const BINS = 24;
const bins = Array.from({ length: BINS }, () => []);
for (const p of cands) bins[Math.floor(((p.a + Math.PI) / (2 * Math.PI)) * BINS) % BINS].push(p);
for (const b of bins) b.sort((p, q) => q.r - p.r);
const order = [...bins.keys()].sort((m, n) => {
  const am = ((m + 0.5) / BINS) * 2 * Math.PI - Math.PI;
  const an = ((n + 0.5) / BINS) * 2 * Math.PI - Math.PI;
  return front({ a: am }) - front({ a: an });
});
let progress = true;
while (picked.length < COUNT && progress) {
  progress = false;
  for (const bi of order) {
    if (picked.length >= COUNT) break;
    const b = bins[bi];
    const idx = b.findIndex(farEnough);
    if (idx >= 0) {
      picked.push(b[idx]);
      b.splice(idx, 1);
      progress = true;
    }
  }
}
if (picked.length < COUNT) throw new Error(`자리가 ${picked.length}개뿐입니다`);
// 둘레 전체에서 고르게 고른 뒤, 첫 소원부터 앞쪽(카메라가 보는 쪽)에 걸리도록 앞쪽 순으로 번호를 매긴다
picked.sort((p, q) => front(p) - front(q));
const round = (v) => Math.round(v * 100) / 100;
const rows = picked.map((p) => [round(p.x), round(p.y), round(p.z)]);
console.log(`candidates ${cands.length}, picked ${rows.length}`);
console.log('y', Math.min(...rows.map((r) => r[1])), Math.max(...rows.map((r) => r[1])));

const ts = `// 자동 생성: node scripts/tree/make-anchors.mjs — 손으로 고치지 않는다
// V6 나무 잎 덩어리 아래쪽 면의 매다는 점 ${rows.length}개 (나무 기둥 밑동이 원점, 단위는 V6 장면 단위)
// 순서: 광장 시작 카메라가 보는 앞쪽부터. supabase/schema.sql의 tree_anchors와 같은 값이다.
export const ANCHORS: readonly (readonly [number, number, number])[] = [
${rows.map((r) => `  [${r.join(', ')}],`).join('\n')}
];
`;
fs.writeFileSync(new URL('../../src/magic-tree/anchors.ts', import.meta.url), ts);

const sqlPath = new URL('../../supabase/schema.sql', import.meta.url);
const sql = fs.readFileSync(sqlPath, 'utf8');
const block = `-- anchors:begin (자동 생성: node scripts/tree/make-anchors.mjs)\ninsert into public.tree_anchors (anchor, x, y, z) values\n${rows
  .map((r, i) => `  (${i}, ${r.join(', ')})`)
  .join(',\n')}\non conflict (anchor) do update set x = excluded.x, y = excluded.y, z = excluded.z;\n-- anchors:end`;
if (!sql.includes('-- anchors:begin')) throw new Error('schema.sql에 anchors 표시 구간이 없습니다');
fs.writeFileSync(sqlPath, sql.replace(/-- anchors:begin[\s\S]*?-- anchors:end/, block));
console.log('wrote src/magic-tree/anchors.ts, supabase/schema.sql');
