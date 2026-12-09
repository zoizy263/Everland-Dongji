// 동작 검증: node scripts/verify/interactions.mjs  (개발 서버 필요, Chromium 에뮬레이션)
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const BASE = process.env.BASE ?? 'http://127.0.0.1:4321';
const results = [];
const ok = (name, pass, detail = '') => results.push(`${pass ? 'PASS' : 'FAIL'} ${name}${detail ? ' — ' + detail : ''}`);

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
const enOpacity = await link.locator('[lang=en]').evaluate((e) => getComputedStyle(e).opacity);
const after = await link.boundingBox();
ok('메뉴 근접(30px) → 영어', near === 'en' && enOpacity === '1', `data-lang=${near}, en opacity=${enOpacity}`);
ok('메뉴 전환 시 상자 고정', JSON.stringify(before) === JSON.stringify(after), `${before.width}x${before.height} → ${after.width}x${after.height}`);
await page.mouse.move(700, 600);
await page.waitForTimeout(400);
ok('메뉴 벗어나면 한국어', (await link.locator('[data-bi]').getAttribute('data-lang')) === null);

// 2. Ch01 5초 자동 전환
await page.waitForTimeout(5600);
const introTop = await page.evaluate(() => document.getElementById('ch01-intro').getBoundingClientRect().top);
ok('Ch01 약 5초 후 소개 장면으로 이동', Math.abs(introTop) < 4, `intro top=${introTop.toFixed(1)}`);

// 3. Begin the Story → Ch02 입력창 포커스
await page.click('[data-begin]');
await page.waitForTimeout(2500);
ok('Begin the Story → 입력창 포커스', await page.evaluate(() => document.activeElement?.id === 'memory-input'));

// 4. Ch02 빈 값, 입력, 3단계 완료 → Ch03 어둠 글자
await page.click('[data-memory-submit]');
ok('빈 값 제출 시 오류 문구', await page.locator('[data-memory-error]').isVisible());
for (const t of ['시험이 걱정됐다', '친구와 다퉜던 일', '아주아주긴문장'.repeat(6)]) {
  await page.fill('[data-memory-input]', t);
  await page.keyboard.press('Enter');
}
await page.waitForTimeout(2600);
const words = await page.locator('[data-dark-words] li').count();
const ch03Top = await page.evaluate(() => document.getElementById('ch03').getBoundingClientRect().top);
ok('3개 입력 → Ch03 어둠 속 글자 3개', words === 3, `words=${words}`);
ok('3개 입력 후 Ch03로 이동', Math.abs(ch03Top) < 4, `ch03 top=${ch03Top.toFixed(1)}`);

// 5. Ch05 소망 → 오너먼트 → 소망 보기
await page.locator('#ch05').scrollIntoViewIfNeeded();
await page.fill('[data-wish-input]', '가족 모두 건강하기를');
await page.click('.wish-submit');
await page.waitForTimeout(200);
const orn = page.locator('.ornament-button').first();
ok('소망 제출 → 오너먼트 생김', (await page.locator('.ornament').count()) === 1);
await orn.click();
ok('오너먼트 누르면 소망 보임', (await page.locator('.ornament-wish').first().textContent()) === '가족 모두 건강하기를' && (await page.locator('.ornament-wish').first().isVisible()));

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

// 8. 키보드 포커스 → 영어
await page.goto(BASE + '/guide/');
await page.keyboard.press('Tab'); // skip link
await page.keyboard.press('Tab'); // logo
await page.keyboard.press('Tab'); // 첫 메뉴
await page.waitForTimeout(400);
const focusEn = await page.evaluate(() => getComputedStyle(document.activeElement.querySelector('[lang=en]')).opacity);
ok('키보드 포커스 → 영어', focusEn === '1', `opacity=${focusEn}`);
await ctx.close();

// 9. 터치: 본문 블록 탭 → 영어, 다시 탭 → 한국어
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
ok('터치 탭 → 영어 / 다시 탭 → 한국어 (합성 터치)', t1 === 'en' && t2 === null, `${t1} → ${t2}`);
await tctx.close();

// 10. 축소 모션: Ch01 전환은 즉시
const rctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
const rp = await rctx.newPage();
await rp.goto(BASE + '/', { waitUntil: 'networkidle' });
await rp.waitForTimeout(5300);
const rTop = await rp.evaluate(() => document.getElementById('ch01-intro').getBoundingClientRect().top);
ok('축소 모션: 5초 후 즉시 전환', Math.abs(rTop) < 2, `top=${rTop}`);
await rctx.close();

await browser.close();
ok('페이지 스크립트 오류 없음', errs.length === 0, errs.join(' | '));
console.log(results.join('\n'));
