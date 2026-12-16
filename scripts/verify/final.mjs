// 최종 수정(2026-12-18) 검증: node scripts/verify/final.mjs
// 필요: 공용 저장소 모드 빌드 + 미리보기 서버(4321) + 가짜 Supabase(54321, 비어 있는 상태로 시작)
//   node scripts/verify/mock-supabase.mjs 54321 &
//   PUBLIC_SUPABASE_URL=http://127.0.0.1:54321 PUBLIC_SUPABASE_ANON_KEY=test-anon-key npx astro build
//   npx astro preview --port 4321 --host 127.0.0.1 &
// Chromium 에뮬레이션이다. 실제 Supabase, Safari, 실제 휴대폰은 이 스크립트로 확인되지 않는다.
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const BASE = process.env.BASE ?? 'http://127.0.0.1:4321';
const MOCK = process.env.MOCK ?? 'http://127.0.0.1:54321';
const results = [];
const ok = (name, pass, detail = '') => results.push(`${pass ? 'PASS' : 'FAIL'} ${name}${detail ? ' — ' + detail : ''}`);
process.on('exit', () => console.log(results.join('\n')));
const mockLog = () => fetch(MOCK + '/__log').then((r) => r.json());
const GL = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
const browser = await chromium.launch({ args: GL });
const errs = [];
const watch = (pg) => pg.on('pageerror', (e) => errs.push(`${pg.url()}: ${e.message}`));
const curIdx = (pg) => pg.evaluate(() => { const ps = [...document.querySelectorAll('main[data-hscroll] [data-panel]')]; let b = 0; ps.forEach((p, i) => { if (Math.abs(p.getBoundingClientRect().left) < Math.abs(ps[b].getBoundingClientRect().left)) b = i; }); return b; });
const stepText = (pg) => pg.locator('[data-hs-count]').textContent();
const v6Ready = (pg) => pg.waitForFunction(() => document.documentElement.dataset.v6 === 'ready', null, { timeout: 180000, polling: 500 });

/* ---------------- 1. 화면 정렬과 잘림 (여러 크기, 브라우저 확대·축소) ---------------- */
// 확대 비율은 '같은 창에서 CSS 화면이 좁아지고 픽셀 비율이 커지는 것'으로 흉내 낸다 (예: 1440×900 창의 125% = 1152×720 CSS px, DPR 1.25)
const SIZES = [
  ['desktop 1440×900', 1440, 900, 1],
  ['desktop 1920×1080', 1920, 1080, 1],
  ['laptop 1366×768', 1366, 768, 1],
  ['laptop 1280×720', 1280, 720, 1],
  ['zoom 110% (1440×900)', 1309, 818, 1.1],
  ['zoom 125% (1440×900)', 1152, 720, 1.25],
  ['zoom 150% (1440×900)', 960, 600, 1.5],
  ['zoom 80% (1440×900)', 1800, 1125, 0.8],
  ['tablet 834×1194', 834, 1194, 2],
  ['mobile 390×844', 390, 844, 3],
  ['mobile 375×667', 375, 667, 2],
  ['mobile landscape 844×390', 844, 390, 3],
];
for (const [name, w, h, dpr] of (process.env.SKIP_SIZES ? [] : SIZES)) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dpr, hasTouch: w < 900, isMobile: w < 500 });
  const pg = await ctx.newPage();
  watch(pg);
  await pg.goto(BASE + '/#ch01-intro', { waitUntil: 'networkidle' });
  await pg.waitForTimeout(400);
  const n = await pg.evaluate(() => document.querySelectorAll('main[data-hscroll] [data-panel]').length);
  const problems = [];
  for (let i = 0; i < n; i++) {
    if (i > 0) {
      // 실제 사용처럼 '다음' 버튼으로 넘기고, 부드러운 이동이 끝나기를 기다린다
      if (i === 1) await pg.evaluate(() => document.querySelector('main[data-hscroll]').scrollTo({ left: 0 }));
      await pg.click('[data-hs-next]');
      await pg.waitForTimeout(1200);
    } else {
      await pg.evaluate(() => document.querySelector('main[data-hscroll]').scrollTo({ left: 0 }));
      await pg.waitForTimeout(300);
    }
    const r = await pg.evaluate((i) => {
      const ps = [...document.querySelectorAll('main[data-hscroll] [data-panel]')];
      const p = ps[i];
      const pr = p.getBoundingClientRect();
      const vw = document.documentElement.clientWidth;
      const vh = innerHeight;
      const prev = ps[i - 1]?.getBoundingClientRect();
      const next = ps[i + 1]?.getBoundingClientRect();
      const header = document.querySelector('[data-header]').getBoundingClientRect();
      const nav = document.querySelector('.hs-nav').getBoundingClientRect();
      const fits = p.scrollHeight <= p.clientHeight + 1;
      const bad = [];
      for (const el of p.querySelectorAll('a, button, input, h1, h2, label, p, legend')) {
        const cs = getComputedStyle(el);
        if (el.closest('[hidden]') || cs.visibility === 'hidden' || el.closest('.visually-hidden') || el.classList.contains('visually-hidden')) continue;
        const b = el.getBoundingClientRect();
        if (b.width === 0 || b.height === 0) continue;
        // 가로: 화면 밖으로 나가지 않는다
        if (b.left < pr.left - 1 || b.right > pr.left + vw + 1) bad.push(`${el.tagName}.${el.className} x ${b.left.toFixed(0)}–${b.right.toFixed(0)}`);
        // 세로: 장 안에서 스크롤로 닿을 수 있다
        const top = b.top - pr.top + p.scrollTop;
        if (top < -1 || top + b.height > p.scrollHeight + 1) bad.push(`${el.tagName}.${el.className} y unreachable`);
        // 한 화면에 맞는 장이면 메뉴바·이전/다음 버튼에 가리지 않는다
        if (fits && !el.closest('.scene-hero')) {
          if (b.top < header.bottom - 2 && b.bottom > header.top) bad.push(`${el.tagName}.${(el.className || '').toString().slice(0, 20)} under header (${b.top.toFixed(0)} < ${header.bottom.toFixed(0)})`);
          const overNav = b.right > nav.left && b.left < nav.right && b.bottom > nav.top && b.top < nav.bottom;
          if (overNav) bad.push(`${el.tagName}.${(el.className || '').toString().slice(0, 20)} under prev/next`);
          if (b.bottom > vh + 1) bad.push(`${el.tagName} below the screen`);
        }
      }
      return {
        left: pr.left,
        width: pr.width,
        vw,
        prevVisible: prev ? prev.right > 0.5 : false,
        nextVisible: next ? next.left < vw - 0.5 : false,
        fits,
        bad: bad.slice(0, 4),
        overflowX: document.documentElement.scrollWidth > vw,
      };
    }, i);
    if (Math.abs(r.left) > 0.5 || Math.abs(r.width - r.vw) > 0.5) problems.push(`#${i + 1} 정렬 left=${r.left.toFixed(2)} width=${r.width}/${r.vw}`);
    if (r.prevVisible || r.nextVisible) problems.push(`#${i + 1} 이웃 장 노출`);
    if (r.bad.length) problems.push(`#${i + 1} ${r.bad.join('; ')}`);
    if (r.overflowX) problems.push(`#${i + 1} 문서 가로 넘침`);
    if (name === 'desktop 1440×900' || name === 'mobile 390×844' || name === 'zoom 150% (1440×900)') {
      await pg.screenshot({ path: `scripts/verify/out/final-${w}x${h}-${i + 1}.png` });
    }
  }
  ok(`정렬·잘림 ${name}: 6장 모두 화면에 정확히 맞고 필수 요소가 잘리지 않음`, problems.length === 0, problems.slice(0, 4).join(' | '));
  await ctx.close();
}

/* ---------------- 2. 메인 체험 순서 + 3D 완료 → 매직트리 + 감정 삭제 + 다시 체험하기 ---------------- */
const ctxA = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const A = await ctxA.newPage();
watch(A);
await A.goto(BASE + '/', { waitUntil: 'networkidle' });
const order = await A.evaluate(() => [...document.querySelectorAll('main[data-hscroll] [data-panel]')].map((p) => `${p.dataset.step}:${p.querySelector('[id]')?.id ?? p.id ?? ''}`));
ok('순서: 1 메인 → 2 동지 소개 → 3 감정 놓기 → 4 3D 액막이 → 5 매직트리 → 6 완료', order.map((o) => o.split(':')[0]).join(',') === '1,2,3,4,5,6' && order[2].includes('ch02') && order[3].includes('ch03') && order[4].includes('ch05') && order[5].includes('ch06'), order.join(' '));
const intro = await A.locator('#ch01-intro').innerText();
ok('동지 소개: 가장 긴 밤 + 새로운 시작', /longest night/i.test(intro) && /new beginning/i.test(intro) && /새로운 시작/.test(await A.locator('#ch01-intro').textContent()));
await A.waitForTimeout(5600);
ok('1 → 2: 약 5초 뒤 동지 소개', (await curIdx(A)) === 1 && (await stepText(A)) === 'Step 2 / 6', await stepText(A));
await A.click('[data-begin]');
await A.waitForTimeout(1200);
ok('2 → 3: Begin the Story → 감정 놓기', (await curIdx(A)) === 2 && (await stepText(A)) === 'Step 3 / 6', await stepText(A));
await A.fill('[data-memory-input]', '올해 놓치고 싶은 불안');
await A.keyboard.press('Enter');
await A.click('[data-memory-finish]');
await A.waitForURL('**/experience/', { timeout: 8000 });
ok('3 → 4: 감정 놓기 → 3D 액막이(/experience/)', new URL(A.url()).pathname === '/experience/');
await A.waitForFunction(() => document.documentElement.dataset.v7 === 'ready', null, { timeout: 180000, polling: 500 });
await A.click('[data-start-mouse]');
await A.waitForTimeout(800);
// 3D 안의 팥 던지기는 interactions.mjs에서 확인한다. 여기서는 V7의 완료 신호를 보내 흐름만 본다
await A.evaluate(() => window.dispatchEvent(new Event('everland:complete')));
await A.waitForFunction(() => !document.querySelector('[data-exp-done]').hidden, null, { timeout: 15000, polling: 200 });
const afterDone = await A.evaluate(() => [sessionStorage.getItem('everland-dongji:emotions'), sessionStorage.getItem('everland-dongji:ritual')]);
ok('4: 액막이 완료 → 적었던 부정적인 감정 삭제', afterDone[0] === null && afterDone[1] === 'done', JSON.stringify(afterDone));
await A.click('[data-exp-done] a', { force: true });
await A.waitForURL('**/#ch05', { timeout: 8000 });
await A.waitForTimeout(600);
ok('4 → 5: 3D 완료 → 메인의 매직트리 단계로 정확히 복귀', (await curIdx(A)) === 4 && (await stepText(A)) === 'Step 5 / 6', `${A.url()} ${await stepText(A)}`);
const memAfter = await A.evaluate(() => [document.querySelectorAll('[data-memory-list] li').length, document.querySelector('[data-memory-input]').value]);
ok('감정 놓기 장도 빈 상태 (감정이 남지 않음)', memAfter[0] === 0 && memAfter[1] === '', JSON.stringify(memAfter));
const gateStatus = await A.locator('[data-gate-en]').textContent();
ok('4단계 입구: 액막이 완료 상태 표시', /cleared the dark/.test(gateStatus), gateStatus);

/* ---------------- 3. 소원 저장: 중복 방지, 성공 표시, 실패·다시 시도 ---------------- */
const before = (await mockLog()).wishes.length;
const wishA = `방문객 A의 새해 소원 ${Date.now() % 100000}`;
await A.locator('.picker-option').nth(1).click();
await A.fill('[data-wish-input]', wishA);
// 버튼을 빠르게 세 번 누르고 Enter도 누른다
await A.evaluate(() => { const b = document.querySelector('.wish-submit'); b.click(); b.click(); b.click(); document.querySelector('[data-wish-form]').requestSubmit(); });
await A.waitForURL('**/magic-tree/?mine=*', { timeout: 10000 });
const logA = await mockLog();
const savedA = logA.wishes.filter((w) => w.text === wishA);
ok('반복 클릭해도 소원은 한 번만 저장', savedA.length === 1 && logA.wishes.length === before + 1, `rows=${savedA.length}, posts=${logA.log.filter((l) => l.method === 'POST' && l.path.startsWith('/rest/v1/wishes')).length}`);
const myIdA = new URL(A.url()).searchParams.get('mine');
ok('저장된 소원에 서버가 정한 자리와 좌표가 있음', savedA[0]?.id === myIdA && Number.isInteger(savedA[0]?.slot) && typeof savedA[0]?.pos_y === 'number', JSON.stringify(savedA[0]));
await v6Ready(A);
ok('5: 저장 후 V6 매직트리 광장, 내 오너먼트 안내', await A.evaluate(() => !document.querySelector('[data-mt-toast]').hidden));

// 실패 → 오류 안내 + 다시 시도 (응답이 끊겨도 두 번 저장되지 않음)
const ctxF = await browser.newContext({ viewport: { width: 1280, height: 800 } });
const F = await ctxF.newPage();
watch(F);
await F.goto(BASE + '/#ch05', { waitUntil: 'networkidle' });
await fetch(MOCK + '/__fail', { method: 'POST', body: JSON.stringify({ count: 1, mode: 'before' }) });
const wishF = `연결이 끊겨도 한 번만 ${Date.now() % 100000}`;
await F.fill('[data-wish-input]', wishF);
await F.click('.wish-submit');
await F.waitForFunction(() => !document.querySelector('[data-wish-retry]').hidden && !document.querySelector('[data-wish-retry]').disabled, null, { timeout: 15000, polling: 200 });
const errText = await F.locator('[data-wish-error-text]').textContent();
ok('저장 실패: 오류 안내 + 다시 시도 버튼', /could not be saved/.test(errText) && /다시 시도/.test(errText), errText);
await fetch(MOCK + '/__fail', { method: 'POST', body: JSON.stringify({ count: 1, mode: 'after' }) });
await F.click('[data-wish-retry]');
await F.waitForFunction(() => !document.querySelector('[data-wish-retry]').hidden && !document.querySelector('[data-wish-retry]').disabled, null, { timeout: 15000, polling: 200 });
const rowsMid = (await mockLog()).wishes.filter((w) => w.text === wishF).length;
await F.click('[data-wish-retry]');
await F.waitForURL('**/magic-tree/?mine=*', { timeout: 10000 });
const rowsF = (await mockLog()).wishes.filter((w) => w.text === wishF).length;
ok('응답이 끊긴 뒤 다시 시도: 이미 저장된 소원을 이어 쓰고 중복 저장 없음', rowsMid === 1 && rowsF === 1, `after lost response=${rowsMid}, after retry=${rowsF}`);
const status = await F.evaluate(() => sessionStorage.getItem('everland-dongji:wish-saved'));
ok('저장 성공 상태를 기록', !!status && JSON.parse(status).text === wishF);
await ctxF.close();

/* ---------------- 4. 다른 방문객·재접속·다른 기기에서 같은 오너먼트, 같은 자리 ---------------- */
const ctxB = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
const B = await ctxB.newPage();
watch(B);
await B.goto(BASE + '/magic-tree/', { waitUntil: 'networkidle' });
await v6Ready(B);
const posIn = (pg, text) => pg.evaluate((text) => {
  const t = window.magicTreeScene.targets.find((g) => g.userData.wish === text);
  return t ? [t.position.x, t.position.y, t.position.z].map((v) => +v.toFixed(3)) : null;
}, text);
const pA = await posIn(A, wishA);
const pB = await posIn(B, wishA);
ok('다른 기기(휴대폰 화면)에서도 같은 오너먼트가 나무의 같은 자리에', !!pA && JSON.stringify(pA) === JSON.stringify(pB), `${pA} / ${pB}`);
await B.reload({ waitUntil: 'networkidle' });
await v6Ready(B);
ok('새로고침 후에도 같은 자리에 유지', JSON.stringify(await posIn(B, wishA)) === JSON.stringify(pA));
await ctxB.close();
// 브라우저를 닫고 다시 접속 (새 브라우저 프로세스)
const browser2 = await chromium.launch({ args: GL });
const C = await (await browser2.newContext({ viewport: { width: 1920, height: 1080 } })).newPage();
await C.goto(BASE + '/magic-tree/', { waitUntil: 'networkidle' });
await v6Ready(C);
const pC = await posIn(C, wishA);
const cMine = await C.evaluate((t) => window.magicTreeScene.targets.find((g) => g.userData.wish === t)?.userData.mine, wishA);
ok('브라우저를 닫고 다시 접속해도 유지 (다른 방문객으로 보임)', JSON.stringify(pC) === JSON.stringify(pA) && cMine === false, `${pC} mine=${cMine}`);
// 방문객 C가 새 소원을 건다 → A의 오너먼트는 그대로, C는 다른 자리
await C.goto(BASE + '/#ch05', { waitUntil: 'networkidle' });
const wishC = `방문객 C의 소원 ${Date.now() % 100000}`;
await C.fill('[data-wish-input]', wishC);
await C.click('.wish-submit');
await C.waitForURL('**/magic-tree/?mine=*', { timeout: 10000 });
await v6Ready(C);
await browser2.close();
await A.reload({ waitUntil: 'networkidle' });
await v6Ready(A);
const both = await A.evaluate(([a, c]) => {
  const t = window.magicTreeScene.targets;
  const ga = t.find((g) => g.userData.wish === a);
  const gc = t.find((g) => g.userData.wish === c);
  return { a: !!ga, c: !!gc, aMine: ga?.userData.mine, cMine: gc?.userData.mine, dist: ga && gc ? ga.position.distanceTo(gc.position) : 0 };
}, [wishA, wishC]);
ok('다른 방문객의 오너먼트가 쌓이고, 기존 오너먼트를 덮어쓰지 않음', both.a && both.c && both.aMine && !both.cMine && both.dist > 0.6 && JSON.stringify(await posIn(A, wishA)) === JSON.stringify(pA), JSON.stringify(both));

/* ---------------- 5. 오너먼트 배치: 잎 가까이, 겹치지 않음 ---------------- */
await fetch(MOCK + '/__seed', { method: 'POST', body: JSON.stringify({ count: 60 }) });
await A.reload({ waitUntil: 'networkidle' });
await v6Ready(A);
await A.waitForTimeout(1500);
const place = await A.evaluate(() => {
  const { scene, camera, targets } = window.magicTreeScene;
  let leaves = null;
  scene.traverse((o) => { if (o.isInstancedMesh && (!leaves || o.count > leaves.count)) leaves = o; });
  const a = leaves.instanceMatrix.array;
  const pts = [];
  for (let i = 0; i < leaves.count; i++) pts.push([a[i * 16 + 12], a[i * 16 + 13], a[i * 16 + 14]]);
  const res = { n: targets.length, nearLeaves: 0, floating: [], overlaps: 0, onScreen: 0 };
  const boxes = [];
  camera.updateMatrixWorld();
  for (const g of targets) {
    const top = g.position.y + 0.28 + 0.84 / 2; // 줄 위 끝 = 매다는 점
    // 매다는 점 바로 위 0.8 안에 잎이 있어야 한다(빈 공중이 아니다)
    const near = pts.filter(([x, y, z]) => Math.hypot(x - g.position.x, z - g.position.z) < 0.6 && y > top - 0.2 && y < top + 0.8).length;
    if (near >= 3) res.nearLeaves++;
    else res.floating.push(g.userData.id.slice(0, 6));
    const v = g.position.clone().project(camera);
    if (v.z < 1 && Math.abs(v.x) < 1 && Math.abs(v.y) < 1) {
      res.onScreen++;
      const s = g.userData.sprite.scale;
      const d = camera.position.distanceTo(g.position);
      const hpx = (s.y / (2 * d * Math.tan((camera.fov * Math.PI) / 360))) * innerHeight;
      const wpx = hpx * (s.x / s.y);
      boxes.push({ x: ((v.x + 1) / 2) * innerWidth, y: ((1 - v.y) / 2) * innerHeight, w: wpx, h: hpx, d });
    }
  }
  // 화면에서 서로 절반 넘게 겹치는 쌍 (같은 방향에서 보이는 것끼리)
  for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
    const p = boxes[i], q = boxes[j];
    const ox = Math.max(0, Math.min(p.x + p.w / 2, q.x + q.w / 2) - Math.max(p.x - p.w / 2, q.x - q.w / 2));
    const oy = Math.max(0, Math.min(p.y + p.h / 2, q.y + q.h / 2) - Math.max(p.y - p.h / 2, q.y - q.h / 2));
    if (ox * oy > 0.5 * Math.min(p.w * p.h, q.w * q.h)) res.overlaps++;
  }
  return res;
});
ok('배치: 한 화면 60개가 모두 잎 덩어리 바로 아래에 매달림 (빈 공중 없음)', place.n === 60 && place.nearLeaves === 60, JSON.stringify(place));
ok('배치: 시작 화면에서 오너먼트끼리 절반 넘게 겹치는 쌍 없음', place.overlaps === 0, `on screen ${place.onScreen}, overlaps ${place.overlaps}`);
await A.screenshot({ path: 'scripts/verify/out/final-tree-60.png' });

/* ---------------- 6. 체험 완료 → 다시 체험하기 (소원은 그대로) ---------------- */
await A.goto(BASE + '/magic-tree/?mine=' + myIdA, { waitUntil: 'networkidle' });
await v6Ready(A);
await A.click('[data-mt-finish]');
await A.waitForURL('**/#ch06');
await A.waitForTimeout(600);
ok('5 → 6: 광장의 "체험 마치기" → 체험 완료 장', (await curIdx(A)) === 5 && (await stepText(A)) === 'Step 6 / 6');
const wishesBefore = (await mockLog()).wishes.length;
const mineBefore = await A.evaluate(() => localStorage.getItem('everland-dongji:my-wishes'));
await A.click('[data-replay]');
await A.waitForLoadState('networkidle');
await A.waitForTimeout(500);
const reset = await A.evaluate(() => ({
  path: location.pathname + location.hash,
  idx: (() => { const t = document.querySelector('main[data-hscroll]'); return Math.round(t.scrollLeft); })(),
  session: Object.keys(sessionStorage).filter((k) => k.startsWith('everland-dongji:') && k !== 'everland-dongji:step'),
  input: document.querySelector('[data-memory-input]').value,
  list: document.querySelectorAll('[data-memory-list] li').length,
  wishInput: document.querySelector('[data-wish-input]').value,
}));
ok('다시 체험하기: 처음 장면, 감정·진행·소원 입력 초기화', reset.path === '/' && reset.idx === 0 && reset.session.length === 0 && reset.input === '' && reset.list === 0 && reset.wishInput === '', JSON.stringify(reset));
const wishesAfter = (await mockLog()).wishes.length;
ok('다시 체험하기: 매직트리 소원·내 오너먼트 표시는 그대로', wishesAfter === wishesBefore && (await A.evaluate(() => localStorage.getItem('everland-dongji:my-wishes'))) === mineBefore, `${wishesBefore} → ${wishesAfter}`);
// 두 번째 체험: 3D가 처음 상태로 시작
await A.goto(BASE + '/#ch02', { waitUntil: 'networkidle' });
await A.fill('[data-memory-input]', '두 번째 체험의 걱정');
await A.keyboard.press('Enter');
await A.click('[data-memory-finish]');
await A.waitForURL('**/experience/');
await A.waitForFunction(() => document.documentElement.dataset.v7 === 'ready', null, { timeout: 180000, polling: 500 });
const fresh = await A.evaluate(() => ({ intro: !document.querySelector('[data-exp-intro]').hidden, hud: document.querySelector('[data-exp-hud]').hidden, done: document.querySelector('[data-exp-done]').hidden, emotions: JSON.parse(sessionStorage.getItem('everland-dongji:emotions')).map((e) => [e.text, e.removed]), ritual: sessionStorage.getItem('everland-dongji:ritual') }));
ok('반복 체험: 3D가 처음 상태(입장 안내, 완료 아님)로 시작하고 새 감정만 있음', fresh.intro && fresh.hud && fresh.done && fresh.emotions.length === 1 && fresh.emotions[0][1] === false && fresh.ritual === null, JSON.stringify(fresh));
// 뒤로 가기(bfcache)로 돌아와도 이전 진행을 이어 보이지 않는다
await A.click('[data-start-mouse]');
await A.waitForTimeout(600);
await A.goto(BASE + '/directions/');
await A.goBack();
await A.waitForFunction(() => document.documentElement.dataset.v7 === 'ready', null, { timeout: 180000, polling: 500 });
ok('뒤로 가기로 3D에 돌아오면 처음부터 (안개·조명·위치 초기화)', await A.evaluate(() => !document.querySelector('[data-exp-intro]').hidden));
await ctxA.close();

/* ---------------- 7. 동지 풍습 정보 페이지 (독립 메뉴, 진행 상태 유지) ---------------- */
const ctxT = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const T = await ctxT.newPage();
watch(T);
await T.goto(BASE + '/#ch02', { waitUntil: 'networkidle' });
await T.fill('[data-memory-input]', '정보를 보고 돌아올 걱정');
await T.keyboard.press('Enter');
await T.click('[data-menu-open]');
await T.waitForTimeout(400);
const sheet = await T.locator('.sheet-list [lang=en]').allTextContents();
ok('햄버거 메뉴에 한국의 동지 풍습 (Dongji Traditions)', sheet.includes('Dongji Traditions'), sheet.join('|'));
await T.click('.sheet-list a[href="/traditions/"]');
await T.waitForURL('**/traditions/');
const trad = await T.evaluate(() => ({
  track: !!document.querySelector('main[data-hscroll]'),
  steps: !!document.querySelector('[data-hs-count]'),
  text: document.body.textContent,
  sections: [!!document.getElementById('customs-intro'), !!document.getElementById('ch04')],
}));
const topics = ['Red Bean Porridge', 'Red Beans Against Misfortune', '24 seasonal', 'Calendars', '팥죽', '액막이', '달력', '24절기'].filter((t) => !trad.text.includes(t));
ok('동지 풍습 페이지: 팥·팥죽·액막이·달력·24절기 설명, 단계 번호 없음', !trad.track && !trad.steps && trad.sections.every(Boolean) && topics.length === 0, `missing: ${topics.join(',')}`);
const topNav = await T.locator('.primary .nav-link [lang=en]').allTextContents();
ok('상단 메뉴는 Dongji Night / Directions 유지', topNav.join('|') === 'Dongji Night|Directions', topNav.join('|'));
await T.click('[data-resume]');
await T.waitForURL(BASE + '/');
await T.waitForTimeout(800);
const resumed = await T.evaluate(() => [document.querySelectorAll('[data-memory-list] li').length]);
ok('정보 페이지에서 돌아오면 보던 단계(3 감정 놓기)와 입력이 그대로', (await curIdx(T)) === 2 && (await stepText(T)) === 'Step 3 / 6' && resumed[0] === 1, `${await stepText(T)} list=${resumed}`);
await T.goto(BASE + '/directions/');
await T.goBack();
await T.waitForTimeout(800);
ok('오시는 길에서 뒤로 가기도 같은 단계', (await curIdx(T)) === 2);
await ctxT.close();

/* ---------------- 8. 입력 중 휠·키보드로 넘어가지 않음 (소원 입력) ---------------- */
const ctxI = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const I = await ctxI.newPage();
await I.goto(BASE + '/#ch05', { waitUntil: 'networkidle' });
await I.click('[data-wish-input]');
await I.keyboard.type('입력 중');
await I.mouse.wheel(0, 500);
await I.waitForTimeout(900);
await I.keyboard.press('ArrowRight');
await I.keyboard.press('PageDown');
await I.waitForTimeout(900);
ok('소원 입력 중: 휠·←→·PageDown으로 장이 넘어가지 않음', (await curIdx(I)) === 4 && (await I.inputValue('[data-wish-input]')) === '입력 중');
await I.locator('.picker-option input').nth(2).focus();
await I.keyboard.press('ArrowRight');
await I.waitForTimeout(700);
ok('오너먼트 고르는 중: 화살표는 선택만 바꾸고 장은 그대로', (await curIdx(I)) === 4 && (await I.locator('[data-ornament-choice]:checked').getAttribute('value')) === '4');
await ctxI.close();

/* ---------------- 9. 비밀 정보와 감정 전송 없음 ---------------- */
const log = await mockLog();
const posts = log.log.filter((l) => l.method === 'POST' && l.path.startsWith('/rest/v1/wishes'));
ok('공용 저장소로 보낸 값은 id·text·design뿐', posts.every((p) => Object.keys(JSON.parse(p.body)).sort().join(',') === 'design,id,text'), `${posts.length} posts`);
ok('감정 놓기 내용은 공용 저장소로 보내지 않음', !log.log.some((l) => /불안|걱정/.test(l.body) && !/소원/.test(l.body)));

await browser.close();
ok('스크립트 오류 없음', errs.filter((e) => !/getUserMedia|camera|NotFound|NotAllowed|Requested device/i.test(e)).length === 0, errs.slice(0, 3).join(' | '));
