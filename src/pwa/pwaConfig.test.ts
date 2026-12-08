import { expect, test } from 'vitest'
import { PWA_OPTIONS } from './pwaConfig'

test('상대 경로 매니페스트 및 기본 메타 설정', () => {
  expect(PWA_OPTIONS.registerType).toBe('prompt')
  expect(PWA_OPTIONS.injectRegister).toBeNull()
  expect(PWA_OPTIONS.scope).toBe('./')
  expect(PWA_OPTIONS.devOptions?.enabled).toBe(false)

  const manifest = PWA_OPTIONS.manifest
  expect(manifest && typeof manifest === 'object').toBe(true)
  if (!manifest || typeof manifest !== 'object') return

  expect(manifest.id).toBe('./')
  expect(manifest.name).toBe('배치해봄')
  expect(manifest.short_name).toBe('배치해봄')
  expect(manifest.description).toBe('평면도 위에 실제 cm 크기의 가구를 배치해 보는 시뮬레이터')
  expect(manifest.lang).toBe('ko')
  expect(manifest.display).toBe('standalone')
  expect(manifest.start_url).toBe('./')
  expect(manifest.scope).toBe('./')
  expect(manifest.theme_color).toBe('#7c3aed')
  expect(manifest.background_color).toBe('#eef0f3')

  const icons = manifest.icons ?? []
  expect(icons).toHaveLength(3)
  for (const icon of icons) {
    expect(icon.src.startsWith('/')).toBe(false)
  }
  expect(icons.map(i => [i.src, i.sizes, i.purpose])).toEqual([
    ['icons/icon-192.png', '192x192', 'any'],
    ['icons/icon-512.png', '512x512', 'any'],
    ['icons/icon-maskable-512.png', '512x512', 'maskable'],
  ])
})

test('Workbox 프리캐시에 .mjs(PDF 워커)와 3MB 상한 및 캐시 정리 포함', () => {
  expect(PWA_OPTIONS.workbox?.globPatterns).toEqual([
    '**/*.{js,mjs,css,html,svg,png,webmanifest}',
  ])
  expect(PWA_OPTIONS.workbox?.maximumFileSizeToCacheInBytes).toBe(3 * 1024 * 1024)
  expect(PWA_OPTIONS.workbox?.navigateFallback).toBe('index.html')
  expect(PWA_OPTIONS.workbox?.cleanupOutdatedCaches).toBe(true)
})
