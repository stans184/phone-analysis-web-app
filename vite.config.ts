import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';
import { PROD_CSP } from './scripts/csp.ts';

// GitHub Pages 프로젝트 사이트는 /<저장소명>/ 아래에서 서빙된다.
// 배포 워크플로우가 VITE_BASE_PATH 를 주입하고, 로컬에서는 '/' 를 쓴다.
const base = process.env.VITE_BASE_PATH || '/';

/** 프로덕션 빌드에서만 CSP 메타태그를 <head> 맨 앞에 넣는다 (개발 서버 HMR과 충돌 방지). */
function cspMetaPlugin(): Plugin {
  return {
    name: 'inspector:csp-meta',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler: () => [
        {
          tag: 'meta',
          attrs: { 'http-equiv': 'Content-Security-Policy', content: PROD_CSP },
          injectTo: 'head-prepend',
        },
      ],
    },
  };
}

export default defineConfig({
  base,
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'prompt',
      // 인라인 등록 스크립트는 script-src 'self' 에 막히므로 직접 import 해서 번들에 포함한다.
      injectRegister: false,
      includeAssets: ['favicon.svg', 'apple-touch-icon.png'],
      manifest: {
        id: base,
        name: '폰 하드웨어 인스펙터',
        short_name: 'HW 인스펙터',
        description:
          '아이폰 sysdiagnose · 갤럭시 bugreport 로그를 기기 안에서만 분석해 부품 제조사와 배터리 수명을 보여 주는 오프라인 도구',
        lang: 'ko',
        dir: 'ltr',
        start_url: base,
        scope: base,
        display: 'standalone',
        background_color: '#0c0d0b',
        theme_color: '#0c0d0b',
        icons: [
          { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png' },
          { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2,webmanifest}'],
        navigateFallback: 'index.html',
        cleanupOutdatedCaches: true,
      },
    }),
    cspMetaPlugin(),
  ],
  worker: {
    format: 'es',
  },
  build: {
    // CSP 는 font-src 를 따로 두지 않아 default-src 'self' 를 따른다 → data: 폰트가 막히므로 에셋 인라인을 끈다.
    assetsInlineLimit: 0,
    // polyfill 은 fetch 를 사용하므로 끈다 (최신 Safari/Chrome 은 modulepreload 를 기본 지원).
    modulePreload: { polyfill: false },
  },
  server: { host: '127.0.0.1' },
  preview: { host: '127.0.0.1' },
});
