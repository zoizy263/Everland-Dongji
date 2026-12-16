// 동작 검증: node scripts/verify/interactions.mjs  (개발 서버 필요, Chromium 에뮬레이션)
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const BASE = process.env.BASE ?? 'http://127.0.0.1:4321';
const results = [];
const ok = (name, pass, detail = '') => results.push(`${pass ? 'PASS' : 'FAIL'} ${name}${detail ? ' — ' + detail : ''}`);
// 중간에 멈춰도 그때까지의 결과는 출력한다
process.on('uncaughtException', (e) => { ok('스크립트 실행', false, e.message.split('\n')[0]); console.log(results.join('\n')); process.exit(1); });

const MOCK = process.env.MOCK ?? 'http://127.0.0.1:54321'; // scripts/verify/mock-supabase.mjs (공용 저장소 모드로 빌드했을 때)
// 지금 장: 왼쪽 끝이 화면 왼쪽(0)에 가장 가까운 장
const idx = (pg) => pg.evaluate(() => { const ps = [...document.querySelectorAll('main[data-hscroll] [data-panel]')]; let b = 0; ps.forEach((p, i) => { if (Math.abs(p.getBoundingClientRect().left) < Math.abs(ps[b].getBoundingClientRect().left)) b = i; }); return b; });
const panelIndex = (pg, sel) => pg.evaluate((sel) => [...document.querySelectorAll('main [data-panel]')].findIndex((p) => p.contains(document.querySelector(sel))), sel);
const settle = (pg) => pg.waitForTimeout(1100);

const seeded = await fetch(MOCK + '/__seed', { method: 'POST', body: JSON.stringify({ count: 70 }) }).then((r) => r.json()).catch(() => null);

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await ctx.newPage();
const errs = [];
page.on('pageerror', (e) => errs.push(e.message));
await page.goto(BASE + '/', { waitUntil: 'networkidle' });

// 1. 메뉴 근접 전환 + 레이아웃 고정
const link = page.locator('.nav-link').first();
const before = await link.boundingBox();
await page.mouse.move(before.x + before.width / 2, before.y + before.height + 30); // 30px 아래 = 근접
await page.waitForTimeout(400);
const near = await link.locator('[data-bi]').getAttribute('data-lang');
const koOpacity = await link.locator('[lang=ko]').evaluate((e) => getComputedStyle(e).opacity);
const after = await link.boundingBox();
ok('메뉴 근접(30px) → 한국어', near === 'ko' && koOpacity === '1', `data-lang=${near}, ko opacity=${koOpacity}`);
ok('메뉴 전환 시 상자 고정', JSON.stringify(before) === JSON.stringify(after), `${before.width}x${before.height} → ${after.width}x${after.height}`);
await page.mouse.move(700, 600);
await page.waitForTimeout(400);
ok('메뉴 벗어나면 영어(기본)', (await link.locator('[data-bi]').getAttribute('data-lang')) === null);

// 1-b. 상단 메뉴는 두 항목
const navTexts = await page.locator('.primary .nav-link [lang=en]').allTextContents();
ok('상단 메뉴 두 항목 (Dongji Night / Directions)', navTexts.join('|') === 'Dongji Night|Directions', navTexts.join('|'));
const sheetTexts = await page.locator('.sheet-list [lang=en]').allTextContents();
ok('전체 메뉴 시트: 두 항목 + 한국의 동지 풍습', sheetTexts.join('|') === 'Dongji Night|Dongji Traditions|Directions', sheetTexts.join('|'));

// 2. 가로 진행: 스크롤바 없음, Ch01 5초 자동 전환
const bars = await page.evaluate(() => { const t = document.querySelector('main[data-hscroll]'); return { docV: document.documentElement.scrollHeight > innerHeight, docH: document.documentElement.scrollWidth > innerWidth, trackBar: t.offsetHeight - t.clientHeight, panels: t.querySelectorAll('[data-panel]').length }; });
ok('가로 트랙: 페이지 세로·가로 스크롤바 없음, 체험 6단계 = 6장', !bars.docV && !bars.docH && bars.trackBar === 0 && bars.panels === 6, JSON.stringify(bars));
await page.waitForTimeout(5600);
ok('Ch01 약 5초 후 소개 장면(2번째 장)으로 가로 이동', (await idx(page)) === 1, `index=${await idx(page)}`);

// 3. Begin the Story → 감정 놓기 (동지 풍습 상세는 메인 과정에서 빠졌다)
await page.click('[data-begin]');
await settle(page);
ok('Begin the Story → 감정 놓기(3번째 장)', (await idx(page)) === 2 && (await panelIndex(page, '#ch02')) === 2, `index=${await idx(page)}`);
ok('메인 과정에 동지 풍습 상세 장면 없음', await page.evaluate(() => !document.querySelector('main #customs-intro, main #ch04')));

// 3-b. 휠·키보드·버튼으로 넘기기
await page.mouse.move(720, 450);
await page.mouse.wheel(0, -120);
await settle(page);
ok('휠(세로) → 이전 장으로 가로 이동', (await idx(page)) === 1, `index=${await idx(page)}`);
await page.mouse.wheel(0, 120);
await settle(page);
ok('휠(세로) → 다음 장으로 가로 이동', (await idx(page)) === 2, `index=${await idx(page)}`);
await page.click('[data-hs-next]');
await settle(page);
ok('다음 버튼 → 3D 액막이 입구(4단계), 진행 표시 갱신', (await idx(page)) === 3 && (await page.locator('[data-hs-count]').textContent()) === 'Step 4 / 6', await page.locator('[data-hs-count]').textContent());
await page.locator('body').press('ArrowLeft');
await settle(page);
ok('키보드 ← → 이전 장', (await idx(page)) === 2, `index=${await idx(page)}`);
await page.locator('body').press('End');
await settle(page);
await page.mouse.move(720, 450);
await page.mouse.wheel(0, 120);
await settle(page);
const inner = await page.evaluate(() => document.querySelectorAll('main [data-panel]')[5].scrollTop);
ok('내용이 긴 장(완료+푸터)에서는 휠이 먼저 장 안을 세로로 내린다', (await idx(page)) === 5 && inner > 0, `index=${await idx(page)}, scrollTop=${inner}`);
await page.mouse.wheel(60, 0); // 트랙패드 가로 쓸기는 브라우저 기본 스크롤 + 스냅
await settle(page);
ok('트랙패드 가로 쓸기 → 스냅으로 장에 정확히 맞춤', await page.evaluate(() => [...document.querySelectorAll('main [data-panel]')].some((p) => Math.abs(p.getBoundingClientRect().left) < 0.5)));

// 4. Ch02 입력 중에는 넘어가지 않는다 → 3개 입력 → /experience/
await page.goto(BASE + '/#ch02', { waitUntil: 'networkidle' });
await page.waitForTimeout(300);
const ch02Panel = await panelIndex(page, '#ch02');
await page.click('[data-memory-input]');
await page.mouse.wheel(0, 400);
await settle(page);
await page.keyboard.press('ArrowRight');
await settle(page);
ok('감정 입력 중: 휠·→ 키로 장이 넘어가지 않음 (잠금)', (await idx(page)) === ch02Panel && (await page.evaluate(() => document.querySelector('main[data-hscroll]').hasAttribute('data-locked'))), `index=${await idx(page)}`);
await page.click('[data-memory-submit]');
ok('빈 값 제출 시 오류 문구', await page.locator('[data-memory-error]').isVisible());
for (const t of ['시험이 걱정됐다', '친구와 다퉜던 일', '아주아주긴문장'.repeat(6)]) {
  await page.fill('[data-memory-input]', t);
  await page.keyboard.press('Enter');
}
await page.waitForURL('**/experience/', { timeout: 5000 }).catch(() => {});
ok('감정 놓기 3개 입력 → 3D 액막이(/experience/)로 이동', new URL(page.url()).pathname === '/experience/', page.url());
const carried = await page.evaluate(() => JSON.parse(sessionStorage.getItem('everland-dongji:emotions') ?? '[]').length);
ok('감정 3개가 체험 페이지로 이어짐 (sessionStorage)', carried === 3, `count=${carried}`);

// 5. 체험 완료 링크(/#ch05) → 소원 장 → 오너먼트 고르기 → 공용 저장소 → V6 광장
await page.goto(BASE + '/#ch05', { waitUntil: 'networkidle' });
await page.waitForTimeout(400);
ok('/#ch05 → 매직트리 단계(5단계)로 바로 열림', (await idx(page)) === 4 && (await page.locator('[data-hs-count]').textContent()) === 'Step 5 / 6', `index=${await idx(page)}`);
const choices = await page.locator('[data-ornament-choice]').count();
ok('오너먼트 디자인 5종 선택지', choices === 5, `count=${choices}`);
ok('소원 공개·개인정보 주의 안내가 입력창 옆에 있음', await page.locator('#wish-public').isVisible());
await page.locator('.picker-option').nth(2).click();
await page.click('.wish-submit');
ok('빈 소망 제출 시 오류 문구', await page.locator('[data-wish-error]').isVisible());
await page.fill('[data-wish-input]', '연락 주세요 010-1234-5678');
await page.click('.wish-submit');
await page.waitForTimeout(300);
ok('전화번호가 든 소원은 막고 이유를 알려 줌', (await page.locator('[data-wish-error]').textContent()).includes('phone numbers') && (await page.locator('.ornament').count()) === 0);
const mineText = `2027년 가족 모두 건강하기를 ${Date.now() % 10000}`;
await page.fill('[data-wish-input]', mineText);
await page.click('.wish-submit');
await page.waitForTimeout(800);
const orn = page.locator('.ornament-button').first();
const ornSrc = await orn.locator('img').getAttribute('src').catch(() => '');
ok('소망 제출 → 고른 디자인(3번) 오너먼트가 걸리는 순간', (await page.locator('.ornament').count()) === 1 && ornSrc.includes('ornament-3-'), ornSrc);
await page.waitForURL('**/magic-tree/?mine=*', { timeout: 6000 }).catch(() => {});
const myId = new URL(page.url()).searchParams.get('mine');
ok('저장 후 V6 매직트리 광장(/magic-tree/?mine=…)으로 이동', !!myId, page.url());
await page.waitForFunction(() => document.documentElement.dataset.v6 === 'ready', null, { timeout: 120000, polling: 500 });
ok('V6 광장: 내 오너먼트 도착 안내', await page.evaluate(() => document.querySelector('[data-mt-toast]').dataset.shown === 'yes'));
const mineGlow = await page.evaluate((id) => { const g = window.magicTreeScene.targets.find((t) => t.userData.id === id); return g ? { mine: g.userData.mine, halo: g.userData.halo.material.opacity, tex: g.userData.sprite.material.map.image?.src ?? '' } : null; }, myId);
ok('V6 광장: 내 오너먼트가 고른 디자인으로 걸리고 은은하게 빛남', !!mineGlow && mineGlow.mine && mineGlow.halo > 0.15 && mineGlow.tex.includes('ornament-3-'), JSON.stringify(mineGlow));
const shared = await fetch(MOCK + '/__log').then((r) => r.json()).catch(() => null);
if (shared) {
  const posts = shared.log.filter((l) => l.method === 'POST' && l.path.startsWith('/rest/v1/wishes'));
  ok('공용 저장소에 소원 저장 (id·text·design만 전송, 자리는 서버가 정함)', posts.length === 1 && Object.keys(JSON.parse(posts[0].body)).sort().join(',') === 'design,id,text', posts.map((p) => p.body).join(' '));
  const leaked = shared.log.some((l) => /시험이 걱정됐다|친구와 다퉜던 일/.test(l.body));
  ok('액막이 감정은 공용 저장소로 보내지 않음', !leaked);
} else ok('공용 저장소 검증', false, 'mock-supabase 서버에 연결하지 못함');

// 6. 전체 메뉴 시트: 열기, Escape, 포커스 복귀
await page.goto(BASE + '/#ch01', { waitUntil: 'networkidle' });
await page.focus('[data-menu-open]');
await page.keyboard.press('Enter');
await page.waitForTimeout(450);
ok('햄버거 → 메뉴 시트 열림', await page.locator('[data-menu-sheet]').evaluate((d) => d.open));
await page.keyboard.press('Escape');
await page.waitForTimeout(450);
ok('Escape → 닫히고 포커스 복귀', await page.evaluate(() => !document.querySelector('[data-menu-sheet]').open && document.activeElement?.hasAttribute('data-menu-open')));

// 7. 메뉴 클릭 → 정보 페이지, 뒤로 가기
await page.click('.nav-link >> nth=1');
await page.waitForLoadState('networkidle');
ok('오시는 길 메뉴 → /directions/', page.url().endsWith('/directions/'), await page.title());
await page.goBack();
await page.waitForLoadState('networkidle');
ok('뒤로 가기 → 메인', new URL(page.url()).pathname === '/');

// 8. 키보드 포커스 → 한국어
await page.goto(BASE + '/directions/');
await page.keyboard.press('Tab'); // skip link
await page.keyboard.press('Tab'); // logo
await page.keyboard.press('Tab'); // 첫 메뉴
await page.waitForTimeout(400);
const focusEn = await page.evaluate(() => getComputedStyle(document.activeElement.querySelector('[lang=ko]')).opacity);
ok('키보드 포커스 → 한국어', focusEn === '1', `opacity=${focusEn}`);
await ctx.close();

// 9. 터치: 본문 블록 탭 → 한국어, 다시 탭 → 영어
const tctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
const tp = await tctx.newPage();
await tp.goto(BASE + '/animals/', { waitUntil: 'networkidle' });
const sec = tp.locator('#safari');
await sec.scrollIntoViewIfNeeded();
const bb = await sec.boundingBox();
await tp.touchscreen.tap(bb.x + 20, bb.y + 20);
await tp.waitForTimeout(350);
const t1 = await sec.locator('[data-bi]').first().getAttribute('data-lang');
await tp.touchscreen.tap(bb.x + 20, bb.y + 20);
await tp.waitForTimeout(350);
const t2 = await sec.locator('[data-bi]').first().getAttribute('data-lang');
ok('터치 탭 → 한국어 / 다시 탭 → 영어 (합성 터치)', t1 === 'ko' && t2 === null, `${t1} → ${t2}`);
await tctx.close();

// 10. 축소 모션: Ch01 전환은 즉시
const rctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
const rp = await rctx.newPage();
await rp.goto(BASE + '/', { waitUntil: 'networkidle' });
await rp.waitForTimeout(5300);
const rLeft = await rp.evaluate(() => document.getElementById('ch01-intro').getBoundingClientRect().left);
ok('축소 모션: 5초 후 즉시 전환', Math.abs(rLeft) < 2, `left=${rLeft}`);
await rctx.close();

// 11. 기본 언어 영어 + 호랑이 콘텐츠 없음
const lctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const lp = await lctx.newPage();
lp.on('pageerror', (e) => errs.push(e.message));
await lp.goto(BASE + '/', { waitUntil: 'networkidle' });
const htmlLang = await lp.evaluate(() => document.documentElement.lang);
const navEn = await lp.locator('header [data-near] [lang=en]').first().evaluate((e) => getComputedStyle(e).opacity);
ok('기본 언어 영어 (html lang, 메뉴 영어 표시)', htmlLang === 'en' && navEn === '1', `lang=${htmlLang}, en opacity=${navEn}`);
const tigerCount = await lp.evaluate(() => (document.body.innerText.match(/호랑이|tiger/gi) ?? []).length + document.querySelectorAll('[data-tiger]').length);
ok('메인 페이지에 호랑이 콘텐츠 없음', tigerCount === 0, `count=${tigerCount}`);

// 12. 감정 입력은 sessionStorage에만, 새로고침해도 유지
await lp.locator('[data-memory-input]').fill('티익스프레스 앞에서의 불안');
await lp.locator('[data-memory-input]').press('Enter');
const stored = await lp.evaluate(() => [sessionStorage.getItem('everland-dongji:emotions'), localStorage.length, document.cookie]);
await lp.reload({ waitUntil: 'networkidle' });
const afterReload = await lp.locator('[data-memory-list] li').allTextContents();
ok('감정: sessionStorage 저장, localStorage·쿠키 없음', !!stored[0] && JSON.parse(stored[0])[0].text === '티익스프레스 앞에서의 불안' && stored[1] === 0 && stored[2] === '', JSON.stringify(stored));
ok('감정: 새로고침 후 목록 유지', afterReload.length === 1, `${afterReload}`);
await lp.locator('[data-memory-skip]').click();
await lp.waitForURL('**/experience/', { timeout: 5000 }).catch(() => {});
const cleared = await lp.evaluate(() => JSON.parse(sessionStorage.getItem('everland-dongji:emotions') ?? '[]').length);
ok('감정: 건너뛰기 → 감정 없이 체험으로 이동', cleared === 0 && lp.url().endsWith('/experience/'), lp.url());
await lctx.close();

// 13. 3D 체험 (/experience/): V7 맵, 소등, 감정 안개, 팥 던지기, 구역 점등, 완료
const ectx = await browser.newContext({ viewport: { width: 1440, height: 900 } }); // 카메라 권한 없음 → 대체 입력 확인
const ep = await ectx.newPage();
const eErrs = [];
const reqs = [];
ep.on('pageerror', (e) => eErrs.push(e.message));
ep.on('console', (m) => m.type() === 'error' && eErrs.push(m.text()));
ep.on('request', (r) => reqs.push(r.url()));
await ep.goto(BASE + '/', { waitUntil: 'domcontentloaded' });
await ep.evaluate(() => sessionStorage.setItem('everland-dongji:emotions', JSON.stringify([
  { id: 'e1', text: '시험 걱정' }, { id: 'e2', text: '친구와 다툼' }, { id: 'e3', text: 'Fear of the dark' },
])));
await ep.goto(BASE + '/experience/', { waitUntil: 'networkidle' });
await ep.waitForFunction(() => document.documentElement.dataset.v7 === 'ready' && window.everlandMap && window.everlandLighting, null, { timeout: 15000 });
ok('체험: V7 맵 로드 (everlandMap·everlandLighting 전역)', true);
const canvasOk = await ep.evaluate(() => { const c = document.querySelector('canvas'); return !!c && c.width > 0 && c.getBoundingClientRect().width === innerWidth; });
ok('체험: 전체 화면 WebGL 캔버스', canvasOk);
// 헤드리스 Chromium은 WebGL을 소프트웨어로 그려 프레임이 느리다. 시간은 페이지 안의 시계로 잰다
await ep.evaluate(() => { window.__t0 = performance.now(); document.querySelector('[data-start-camera]').click(); }); // getUserMedia 실패 → 대체 입력
const early = await ep.evaluate(() => ({ n: window.everlandMap.getEmotions().length, t: performance.now() - window.__t0 }));
await ep.waitForTimeout(1500);
const fallback = await ep.evaluate(() => !document.querySelector('[data-exp-notice]').hidden && !document.querySelector('[data-exp-camera-toggle]').hidden);
ok('체험: 카메라 없음 → 안내 + 다시 시도 버튼, 클릭 입력으로 진행', fallback);
ok('체험: 5초 전에는 감정 안개 없음 (조명 켜진 상태)', early.n === 0, `emotions=${early.n} at ${early.t.toFixed(0)}ms`);
await ep.waitForFunction(() => window.everlandMap.getEmotions().length > 0, null, { timeout: 20000 });
const huntAt = await ep.evaluate(() => performance.now() - window.__t0);
ok('체험: 소등·감정 배치 시점 ≈ 5초 (헤드리스 지연 허용 12초)', huntAt >= 4900 && huntAt < 12000, `${huntAt.toFixed(0)}ms (느린 헤드리스 렌더링 포함)`);
const hunt = await ep.evaluate(() => ({ em: window.everlandMap.getEmotions(), labels: [...document.querySelectorAll('.emotion-label')].map((e) => e.textContent), hud: !document.querySelector('[data-exp-hud]').hidden }));
ok('체험: 약 5초 후 소등 + 감정 3개 배치', hunt.em.length === 3 && hunt.hud, JSON.stringify(hunt.em.map((e) => e.zone)));
ok('체험: 감정 글자 표시 (사이트 글꼴)', hunt.labels.join('|') === '시험 걱정|친구와 다툼|Fear of the dark', hunt.labels.join('|'));
await ep.screenshot({ path: 'scripts/verify/out/experience-dark.png' }).catch(() => {});

// 각 안개 앞으로 카메라를 옮기고 화면에 투영된 위치를 클릭해 팥을 던진다
async function aimAndThrow(i) {
  const pt = await ep.evaluate((i) => {
    const m = window.everlandMap;
    const g = m.getMarkerObject(i);
    m.camera.position.set(g.position.x, 2.8, g.position.z + 9);
    m.camera.updateMatrixWorld();
    const v = g.position.clone().project(m.camera);
    return { x: (v.x + 1) / 2 * innerWidth, y: (1 - v.y) / 2 * innerHeight };
  }, i);
  await ep.mouse.click(pt.x, pt.y - 10);
  await ep.waitForTimeout(320);
}
// 안개 0의 크기를 페이지 안에서 계속 기록한다 (맞을 때마다 작아지고, 사라질 때는 커지며 흩어진다)
await ep.evaluate(() => { window.__minScale = 1; window.__probe = setInterval(() => { const g = window.everlandMap.getMarkerObject(0); if (g && g.scale.x <= 1) window.__minScale = Math.min(window.__minScale, g.scale.x); }, 16); });
let firstHitShrank = 1;
for (let i = 0; i < 3; i++) {
  for (let k = 0; k < 8; k++) {
    await aimAndThrow(i);
    const gone = await ep.evaluate((i) => window.everlandMap.getEmotions()[i].done || !window.everlandMap.getMarkerObject(i).visible, i);
    if (gone) break;
  }
  await ep.waitForTimeout(1500);
  if (i === 0) {
    const st = await ep.evaluate(() => window.everlandMap.getEmotions()[0]);
    firstHitShrank = await ep.evaluate(() => window.__minScale);
    ok('체험: 클릭 던지기 → 맞은 안개가 줄어듦', firstHitShrank < 1, `min scale=${firstHitShrank.toFixed(2)}`);
    ok('체험: 다섯 번쯤 맞으면 감정이 흩어져 사라짐 (removeEmotion)', st.done === true, JSON.stringify(st));
    const saved = await ep.evaluate(() => JSON.parse(sessionStorage.getItem('everland-dongji:emotions'))[0].removed);
    ok('체험: 사라진 감정은 sessionStorage에 표시', saved === true);
  }
}
await ep.waitForTimeout(2200);
const doneShown = await ep.evaluate(() => !document.querySelector('[data-exp-done]').hidden);
const treeHref = await ep.evaluate(() => document.querySelector('[data-exp-done] a')?.getAttribute('href'));
ok('체험: 모두 사라지면 전체 점등 + 완료 패널', doneShown, JSON.stringify(await ep.evaluate(() => [location.pathname + location.hash, window.everlandMap?.getEmotions().map((e) => e.done)])));
await ep.screenshot({ path: 'scripts/verify/out/experience-done.png' }).catch(() => {});
ok('체험: 완료 → 매직트리 링크', treeHref === '/#ch05', treeHref);
const external = reqs.filter((u) => !u.startsWith(BASE) && !u.startsWith('data:') && !u.startsWith('blob:'));
ok('체험: 외부 요청 없음 (CDN·분석 도구 없음)', external.length === 0, external.slice(0, 3).join(' '));
ok('체험: 스크립트 오류 없음', eErrs.filter((e) => !/getUserMedia|camera|NotFound|NotAllowed|Requested device/i.test(e)).length === 0, eErrs.join(' | '));

// 완료 12초 뒤 매직트리로 자동 이동
await ep.waitForURL('**/#ch05', { timeout: 14000 }).catch(() => {});
ok('체험: 완료 약 12초 뒤 매직트리(/#ch05)로 자동 이동', ep.url().endsWith('/#ch05'), ep.url());
const afterRitual = await ep.evaluate(() => [sessionStorage.getItem('everland-dongji:emotions'), sessionStorage.getItem('everland-dongji:ritual')]);
ok('체험: 액막이를 마치면 적었던 부정적인 감정을 지움', afterRitual[0] === null && afterRitual[1] === 'done', JSON.stringify(afterRitual));

// 재진입: 남은 감정만 다시 나온다
await ep.evaluate(() => sessionStorage.setItem('everland-dongji:emotions', JSON.stringify([
  { id: 'e1', text: 'A', removed: true }, { id: 'e2', text: 'B' },
])));
await ep.goto(BASE + '/experience/', { waitUntil: 'networkidle' });
await ep.waitForFunction(() => document.documentElement.dataset.v7 === 'ready');
await ep.click('[data-start-mouse]');
await ep.waitForTimeout(5800);
const re = await ep.evaluate(() => ({ em: window.everlandMap.getEmotions().map((e) => e.done), left: document.querySelector('[data-exp-remaining] [lang=en]').textContent }));
ok('체험: 재진입 시 이미 걷어 낸 감정은 사라진 상태', re.em[0] === true && re.em[1] !== true, `${JSON.stringify(re.em)} ${re.left}`);
await ectx.close();

// 14. 모바일: 스와이프로 장 넘기기 (Chromium 합성 터치 제스처)
const mctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
const mp = await mctx.newPage();
await mp.goto(BASE + '/#customs-intro', { waitUntil: 'networkidle' });
const cdp = await mctx.newCDPSession(mp);
const startIdx = await idx(mp);
const swipe = async (dx) => {
  const at = (x) => [{ x, y: 600 }];
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: at(dx < 0 ? 330 : 60) });
  for (let i = 1; i <= 12; i++) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: at((dx < 0 ? 330 : 60) + (dx / 12) * i) });
    await mp.waitForTimeout(16);
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await mp.waitForTimeout(1300);
};
await swipe(-264);
const afterLeft = await idx(mp);
await swipe(264);
ok('모바일: 왼쪽 스와이프 → 다음 장, 오른쪽 → 이전 장 (합성 터치)', afterLeft === startIdx + 1 && (await idx(mp)) === startIdx, `${startIdx} → ${afterLeft} → ${await idx(mp)}`);
// 글자·버튼·입력이 화면 밖으로 나가지 않는다 (파노라마 원화는 원래 잘려 보이는 그림)
const mOverflow = await mp.evaluate(() => {
  const t = document.querySelector('main[data-hscroll]');
  const bad = [];
  [...t.querySelectorAll('[data-panel]')].forEach((p, i) => {
    const pr = p.getBoundingClientRect();
    p.querySelectorAll('h2, h3, p, li, button, input, a, dt, dd').forEach((e) => {
      const r = e.getBoundingClientRect();
      if (r.width && (r.right > pr.right + 1 || r.left < pr.left - 1)) bad.push(`${i}:${e.tagName}.${e.className}`);
    });
  });
  return bad;
});
ok('모바일 390px: 글자·버튼이 장 밖으로 넘치지 않음', mOverflow.length === 0, mOverflow.slice(0, 4).join(' '));
await mctx.close();

// 15. 오시는 길: 세로 정보 페이지 (가로 진행 없음)
const dctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const dp = await dctx.newPage();
await dp.goto(BASE + '/directions/', { waitUntil: 'networkidle' });
const dInfo = await dp.evaluate(() => ({ track: !!document.querySelector('main[data-hscroll]'), tall: document.documentElement.scrollHeight > innerHeight, nav: [...document.querySelectorAll('.primary .nav-link [lang=en]')].map((e) => e.textContent) }));
ok('오시는 길: 세로 스크롤 정보 페이지, 같은 상단 메뉴', !dInfo.track && dInfo.tall && dInfo.nav.join('|') === 'Dongji Night|Directions', JSON.stringify(dInfo));
await dctx.close();

// 16. V6 광장: 다른 브라우저(새 컨텍스트)에서도 같은 소원이 보인다
const vErrs = [];
const openPlaza = async (opts = { viewport: { width: 1440, height: 900 } }) => {
  const c = await browser.newContext(opts);
  const pg = await c.newPage();
  pg.on('pageerror', (e) => vErrs.push(e.message));
  pg.on('console', (m) => m.type() === 'error' && vErrs.push(m.text()));
  await pg.goto(BASE + '/magic-tree/', { waitUntil: 'networkidle' });
  await pg.waitForFunction(() => document.documentElement.dataset.v6 === 'ready', null, { timeout: 120000, polling: 500 });
  return { c, pg };
};
const { c: bctx, pg: bp } = await openPlaza();
const bInfo = await bp.evaluate((text) => ({ count: document.querySelector('[data-mt-count] [lang=en]').textContent, onTree: window.magicTreeScene.targets.some((t) => t.userData.wish === text), mine: window.magicTreeScene.targets.filter((t) => t.userData.mine).length, local: !document.querySelector('[data-mt-local]').hidden }), mineText);
ok('V6: 다른 브라우저에서도 방금 건 소원이 나무에 보임 (공용 저장소)', bInfo.onTree && bInfo.count === `${(seeded?.total ?? 70) + 1} wishes on the tree` && !bInfo.local, JSON.stringify(bInfo));
ok('V6: 다른 방문객의 화면에서는 "내 오너먼트" 빛이 없음', bInfo.mine === 0);
// 마우스로 오너먼트를 눌러 소원 보기 (오너먼트는 잎 덩어리 아래 면, 높이 6–10에 걸린다)
await bp.evaluate(() => window.magicTreeScene.camera.position.set(0, 6.5, 19));
await bp.waitForTimeout(600);
const target = await bp.evaluate(() => {
  const { camera, targets } = window.magicTreeScene;
  camera.updateMatrixWorld();
  const pts = targets.map((t) => { const v = t.position.clone().project(camera); return { id: t.userData.id, text: t.userData.wish, x: (v.x + 1) / 2 * innerWidth, y: (1 - v.y) / 2 * innerHeight, z: v.z, d: t.position.distanceTo(camera.position) }; })
    .filter((p) => p.z < 1 && p.x > 200 && p.x < innerWidth - 200 && p.y > 150 && p.y < innerHeight - 260);
  pts.sort((a, b) => a.d - b.d);
  return pts.slice(0, 2);
});
await bp.mouse.move(target[1].x, target[1].y);
await bp.waitForTimeout(2500); // 헤드리스 소프트웨어 렌더링은 프레임이 느려 빛이 천천히 오른다
const halo = await bp.evaluate((id) => window.magicTreeScene.targets.find((t) => t.userData.id === id).userData.halo.material.opacity, target[1].id);
ok('V6: 마우스를 올리면 오너먼트가 은은하게 빛남', halo > 0.2, `halo=${halo.toFixed(2)}`);
await bp.mouse.click(target[0].x, target[0].y);
await bp.waitForTimeout(400);
const dlg = await bp.evaluate(() => ({ open: document.querySelector('[data-mt-dialog]').open, text: document.querySelector('[data-mt-d-text]').textContent, font: getComputedStyle(document.querySelector('[data-mt-d-text]')).fontFamily }));
ok('V6: 오너먼트를 누르면 사이트 디자인 창에 소원이 보임', dlg.open && dlg.text === target[0].text && /Noto Sans KR/.test(dlg.font), `${dlg.text} · ${dlg.font.slice(0, 30)}`);
await bp.keyboard.press('Escape');
ok('V6: Escape → 소원 창 닫힘', !(await bp.evaluate(() => document.querySelector('[data-mt-dialog]').open)));
// 키보드
await bp.locator('.kbd-ornament').first().focus();
await bp.keyboard.press('Enter');
await bp.waitForTimeout(300);
const kOpen = await bp.evaluate(() => document.querySelector('[data-mt-dialog]').open);
await bp.keyboard.press('Escape');
await bp.waitForTimeout(200);
ok('V6: 키보드로 오너먼트 소원 열기·닫기, 포커스 복귀', kOpen && (await bp.evaluate(() => document.activeElement?.classList.contains('kbd-ornament'))));
// 페이지 넘기기 (60개씩, 지우지 않음)
const pg1 = await bp.locator('[data-mt-page]').textContent();
await bp.click('[data-mt-prev]');
await bp.waitForTimeout(300);
const pg0 = await bp.evaluate(() => [document.querySelector('[data-mt-page]').textContent, window.magicTreeScene.targets.length]);
ok('V6: 소원이 60개를 넘으면 나무 화면을 나눠 보기 (지우지 않음)', pg1 === 'Tree 2 / 2' && pg0[0] === 'Tree 1 / 2' && pg0[1] === 60, `${pg1} → ${pg0.join(', ')}`);
// 신고 3회 → 자동 숨김
const reportFrom = async (pg) => {
  const btns = pg.locator('.kbd-ornament');
  const n = await btns.count();
  for (let i = 0; i < n; i++) {
    await btns.nth(i).focus();
    await pg.keyboard.press('Enter');
    if ((await pg.locator('[data-mt-d-text]').textContent()) === mineText) break;
    await pg.keyboard.press('Escape');
  }
  await pg.click('[data-mt-report]');
  await pg.click('[data-mt-report-yes]');
  await pg.waitForTimeout(300);
  return pg.locator('[data-mt-report-done]').textContent();
};
await bp.click('[data-mt-next]');
const r1 = await reportFrom(bp);
ok('V6: 소원 신고 → 접수 안내', r1.startsWith('Thank you'), r1);
// 다른 방문객 두 명의 신고 (3D 창을 더 띄우면 헤드리스 소프트웨어 렌더링이 버티지 못해 REST로 대신 보낸다)
const reportedId = await bp.evaluate((text) => window.magicTreeScene.targets.find((t) => t.userData.wish === text)?.userData.id, mineText);
for (let k = 0; k < 2; k++) {
  await fetch(MOCK + '/rest/v1/wish_reports', { method: 'POST', headers: { apikey: 'test-anon-key', Authorization: 'Bearer test-anon-key', 'Content-Type': 'application/json' }, body: JSON.stringify({ wish_id: reportedId }) });
}
await bp.reload({ waitUntil: 'networkidle' });
await bp.waitForFunction(() => document.documentElement.dataset.v6 === 'ready', null, { timeout: 120000, polling: 500 });
const hidden = await bp.evaluate((text) => !window.magicTreeScene.targets.some((t) => t.userData.wish === text), mineText);
ok('V6: 신고 3건이면 자동으로 숨김 (가짜 Supabase 규칙)', hidden);
await bctx.close();
// 모바일 탭
const { c: tc, pg: tpg } = await openPlaza({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
await tpg.evaluate(() => window.magicTreeScene.camera.position.set(0, 6.5, 17));
await tpg.waitForTimeout(600);
const tpt = await tpg.evaluate(() => {
  const { camera, targets } = window.magicTreeScene;
  camera.updateMatrixWorld();
  return targets.map((t) => { const v = t.position.clone().project(camera); return { x: (v.x + 1) / 2 * innerWidth, y: (1 - v.y) / 2 * innerHeight, z: v.z, d: t.position.distanceTo(camera.position) }; })
    .filter((p) => p.z < 1 && p.x > 40 && p.x < innerWidth - 40 && p.y > 140 && p.y < innerHeight - 260).sort((a, b) => a.d - b.d)[0];
});
await tpg.touchscreen.tap(tpt.x, tpt.y);
await tpg.waitForTimeout(500);
ok('V6 모바일: 오너먼트를 탭하면 소원 창 (합성 터치)', await tpg.evaluate(() => document.querySelector('[data-mt-dialog]').open));
await tc.close();
ok('V6: 스크립트 오류 없음', vErrs.length === 0, vErrs.slice(0, 3).join(' | '));

await browser.close();
ok('페이지 스크립트 오류 없음', errs.length === 0, errs.join(' | '));
console.log(results.join('\n'));
