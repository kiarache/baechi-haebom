/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'
import { PWA_OPTIONS } from './src/pwa/pwaConfig.ts'

// https://vite.dev/config/
export default defineConfig({
  // GitHub Pages 저장소 이름이 아직 없으므로 상대 경로로 배포한다.
  // 어느 하위 경로(/<repo>/)에서도 에셋·pdf.worker가 상대 경로로 로드된다.
  base: './',
  plugins: [react(), VitePWA(PWA_OPTIONS)],
  test: {
    environment: 'jsdom',
  },
})
