import type { VitePWAOptions } from 'vite-plugin-pwa'

// 매니페스트·서비스 워커 설정은 빌드(vite.config.ts)와 단위 테스트가 함께 쓴다.
// GitHub Pages 하위 경로에서도 동작하도록 start_url/scope/id/아이콘은 선행 '/' 없는 상대 경로로 둔다.
export const PWA_OPTIONS: Partial<VitePWAOptions> = {
  registerType: 'prompt',
  injectRegister: null,
  scope: './',
  includeAssets: ['favicon.svg', 'icons/apple-touch-icon-180.png'],
  manifest: {
    id: './',
    name: '배치해봄',
    short_name: '배치해봄',
    description: '평면도 위에 실제 cm 크기의 가구를 배치해 보는 시뮬레이터',
    lang: 'ko',
    display: 'standalone',
    start_url: './',
    scope: './',
    theme_color: '#7c3aed',
    background_color: '#eef0f3',
    icons: [
      { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      {
        src: 'icons/icon-maskable-512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
    ],
  },
  workbox: {
    // 빌드 산출물에서 Workbox가 글롭으로 직접 찾을 대상만 남긴다. 매니페스트·아이콘·
    // favicon은 vite-plugin-pwa가 includeAssets/manifest로 별도 주입하므로 중복되지 않는다.
    // .mjs를 포함해야 pdf.worker.min-*.mjs가 프리캐시된다.
    globPatterns: ['**/*.{js,mjs,css,html}'],
    maximumFileSizeToCacheInBytes: 3 * 1024 * 1024,
    navigateFallback: 'index.html',
    cleanupOutdatedCaches: true,
  },
  devOptions: { enabled: false },
}
