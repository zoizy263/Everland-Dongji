// 화면 검증: node scripts/verify/shots.mjs [outDir]  (개발 서버 http://127.0.0.1:4321 필요)
// - 장면별 스크린샷(1920×1080: Figma 비교용, 1440×900, 834×1194, 390×844)
// - 콘솔 오류, 실패한 요청, 가로 넘침, 화면 밖으로 나간 요소를 기록한다
import fs from 'node:fs';
import { createRequire } from 'node:module';
// 환경에 설치된 Playwright(전역)를 쓴다. 프로젝트 의존성으로 추가하지 않았다.
const { chromium } = createRequire(import.meta.url)('playwright');

const BASE = process.env.BASE ?? 'http://127.0.0.1:4321';
const OUT = process.argv[2] ?? 'test-results/shots';
fs.mkdirSync(OUT, { recursive: true });

const viewports = [
  { name: 'figma', width: 1920, height: 1080 },
  { name: 'desktop', width: 1440, height: 900 },
  { name: 'tablet', width: 834, height: 1194, touch: true },
  { name: 'mobile', width: 390, height: 844, touch: true },
];
const pages = ['/', '/traditions/', '/directions/', '/animals/', '/attractions/', '/guide/'];
const scenes = ['[data-scene="hero"]', '[data-scene="intro"]', '#ch02', '#ch03', '#ch05', '#ch06'];

const browser = await chromium.launch();
const report = [];
for (const vp of viewports) {
  const ctx = await browser.newContext({
    viewport: { width: vp.width, height: vp.height },
    deviceScaleFactor: 1,
    hasTouch: !!vp.touch,
    isMobile: !!vp.touch,
  });
  for (const path of pages) {
    const page = await ctx.newPage();
    const errors = [];
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('response', (r) => r.status() >= 400 && errors.push(`${r.status()} ${r.url()}`));
    await page.goto(BASE + path, { waitUntil: 'networkidle' });
    await page.evaluate(() => document.fonts.ready);
    const slug = path === '/' ? 'home' : path.replaceAll('/', '');
    const checks = await page.evaluate(() => {
      const vw = document.documentElement.clientWidth;
      const out = [];
      document.querySelectorAll('body *').forEach((el) => {
        const r = el.getBoundingClientRect();
        const cs = getComputedStyle(el);
        if (cs.position === 'fixed' || r.width === 0) return;
        // 메인의 가로 트랙은 장이 옆으로 이어지는 것이 정상이다(장 안 넘침은 interactions.mjs가 본다)
        if (el.closest('[aria-hidden="true"], .visually-hidden, dialog, .pano, .glow, .darkness, .stage, .tree-scene, main[data-hscroll]')) return;
        if (r.right > vw + 1 || r.left < -1) out.push(`${el.tagName.toLowerCase()}.${[...el.classList].join('.')} ${Math.round(r.left)}..${Math.round(r.right)}`);
      });
      return { hOverflow: document.documentElement.scrollWidth > vw, offscreen: out.slice(0, 12) };
    });
    if (path === '/') {
      for (const sel of scenes) {
        const el = page.locator(sel).first();
        await el.scrollIntoViewIfNeeded();
        await page.waitForTimeout(250);
        const name = sel.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '');
        await page.screenshot({ path: `${OUT}/${vp.name}-${slug}-${name}.png` });
      }
    } else {
      await page.screenshot({ path: `${OUT}/${vp.name}-${slug}.png`, fullPage: true });
    }
    report.push({ vp: vp.name, path, errors, ...checks });
    await page.close();
  }
  await ctx.close();
}
await browser.close();
fs.writeFileSync(`${OUT}/report.json`, JSON.stringify(report, null, 1));
for (const r of report) console.log(r.vp, r.path, 'errors', r.errors.length, 'hOverflow', r.hOverflow, r.offscreen.length ? r.offscreen : '', r.errors.slice(0, 3));
