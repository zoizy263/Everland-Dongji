// 동작 검증: node scripts/verify/interactions.mjs  (개발 서버 필요, Chromium 에뮬레이션)
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const BASE = process.env.BASE ?? 'http://127.0.0.1:4321';
const results = [];
const ok = (name, pass, detail = '') => results.push(`${pass ? 'PASS' : 'FAIL'} ${name}${detail ? ' — ' + detail : ''}`);
// 중간에 멈춰도 그때까지의 결과는 출력한다
process.on('uncaughtException', (e) => { ok('스크립트 실행', false, e.message.split('\n')[0]); console.log(results.join('\n')); process.exit(1); });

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

// 2. Ch01 5초 자동 전환
await page.waitForTimeout(5600);
const introTop = await page.evaluate(() => document.getElementById('ch01-intro').getBoundingClientRect().top);
ok('Ch01 약 5초 후 소개 장면으로 이동', Math.abs(introTop) < 4, `intro top=${introTop.toFixed(1)}`);

// 3. Begin the Story → Ch02 입력창 포커스
await page.click('[data-begin]');
await page.waitForTimeout(2500);
const customsTop = await page.evaluate(() => document.getElementById('customs-intro').getBoundingClientRect().top);
ok('Begin the Story → 동지 풍습 소개(STEP 1)', Math.abs(customsTop) < 4, `top=${customsTop.toFixed(1)}`);
await page.locator('#ch02').scrollIntoViewIfNeeded();

// 4. Ch02 빈 값, 입력, 3단계 완료 → /experience/ (최종 기획: 3D 맵 체험)
await page.click('[data-memory-submit]');
ok('빈 값 제출 시 오류 문구', await page.locator('[data-memory-error]').isVisible());
for (const t of ['시험이 걱정됐다', '친구와 다퉜던 일', '아주아주긴문장'.repeat(6)]) {
  await page.fill('[data-memory-input]', t);
  await page.keyboard.press('Enter');
}
await page.waitForURL('**/experience/', { timeout: 5000 }).catch(() => {});
ok('3개 입력 → /experience/ 로 이동', new URL(page.url()).pathname === '/experience/', page.url());
const carried = await page.evaluate(() => JSON.parse(sessionStorage.getItem('everland-dongji:emotions') ?? '[]').length);
ok('감정 3개가 체험 페이지로 이어짐 (sessionStorage)', carried === 3, `count=${carried}`);
await page.goto(BASE + '/', { waitUntil: 'networkidle' });

// 5. Ch05 오너먼트 고르기 → 소망 → 오너먼트 → 소망 보기
await page.locator('#ch05').scrollIntoViewIfNeeded();
const choices = await page.locator('[data-ornament-choice]').count();
ok('오너먼트 디자인 5종 선택지', choices === 5, `count=${choices}`);
await page.locator('.picker-option').nth(2).click();
await page.click('.wish-submit');
ok('빈 소망 제출 시 오류 문구', await page.locator('[data-wish-error]').isVisible());
await page.fill('[data-wish-input]', '가족 모두 건강하기를');
await page.click('.wish-submit');
await page.waitForTimeout(1000);
const orn = page.locator('.ornament-button').first();
const ornSrc = await orn.locator('img').getAttribute('src');
const ornLoaded = await orn.locator('img').evaluate((i) => i.complete && i.naturalWidth > 0);
ok('소망 제출 → 고른 디자인(3번) 오너먼트가 걸림', (await page.locator('.ornament').count()) === 1 && ornSrc.includes('ornament-3-') && ornLoaded, ornSrc);
await orn.click();
ok('오너먼트 누르면 소망 보임', (await page.locator('.ornament-wish').first().textContent()) === '가족 모두 건강하기를' && (await page.locator('.ornament-wish').first().isVisible()));
await orn.press('Escape');
ok('Escape → 소망 닫힘', !(await page.locator('.ornament-wish').first().isVisible()));

// 6. 전체 메뉴 시트: 열기, Escape, 포커스 복귀
await page.evaluate(() => window.scrollTo(0, 0));
await page.focus('[data-menu-open]');
await page.keyboard.press('Enter');
await page.waitForTimeout(450);
ok('햄버거 → 메뉴 시트 열림', await page.locator('[data-menu-sheet]').evaluate((d) => d.open));
await page.keyboard.press('Escape');
await page.waitForTimeout(450);
ok('Escape → 닫히고 포커스 복귀', await page.evaluate(() => !document.querySelector('[data-menu-sheet]').open && document.activeElement?.hasAttribute('data-menu-open')));

// 7. 메뉴 클릭 → 정보 페이지, 뒤로 가기
await page.click('.nav-link >> nth=3');
await page.waitForLoadState('networkidle');
ok('오시는 길 메뉴 → /directions/', page.url().endsWith('/directions/'), await page.title());
await page.goBack();
await page.waitForLoadState('networkidle');
ok('뒤로 가기 → 메인', new URL(page.url()).pathname === '/');

// 8. 키보드 포커스 → 한국어
await page.goto(BASE + '/guide/');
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
const rTop = await rp.evaluate(() => document.getElementById('ch01-intro').getBoundingClientRect().top);
ok('축소 모션: 5초 후 즉시 전환', Math.abs(rTop) < 2, `top=${rTop}`);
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
ok('체험: 소등·감정 배치 시점 ≈ 5초', huntAt >= 4900 && huntAt < 9000, `${huntAt.toFixed(0)}ms (느린 헤드리스 렌더링 포함)`);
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

await browser.close();
ok('페이지 스크립트 오류 없음', errs.length === 0, errs.join(' | '));
console.log(results.join('\n'));
