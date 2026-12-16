// @ts-check
import { defineConfig } from 'astro/config';

export default defineConfig({
  server: { host: '127.0.0.1', port: 4321 },
  trailingSlash: 'ignore',
  devToolbar: { enabled: false },
  // 매직트리 V6(main.js)가 최상위 await를 쓴다
  vite: { build: { target: 'es2022' } },
});
