import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import zlib from 'node:zlib'
import { describe, expect, test } from 'vitest'
import { INSTALL_PROMPT_BUFFER_KEY } from '../src/pwa/pwaEnv'

// jsdom 환경에서는 전역 URL이 jsdom 구현이라 fileURLToPath(new URL(...))가 실패한다.
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const PNG_SIG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])

function readPngMeta(relPath: string) {
  const buf = fs.readFileSync(path.join(ROOT, relPath))
  expect(buf.subarray(0, 8).equals(PNG_SIG)).toBe(true)
  expect(buf.subarray(12, 16).toString('ascii')).toBe('IHDR')
  const width = buf.readUInt32BE(16)
  const height = buf.readUInt32BE(20)
  const colorType = buf.readUInt8(25)
  // 첫 번째 스캔라인의 (0, 0) 픽셀 RGB/Alpha 확인을 위해 IDAT 청크를 합쳐 inflate한다.
  const idats: Buffer[] = []
  let offset = 8
  while (offset < buf.length) {
    const len = buf.readUInt32BE(offset)
    const type = buf.subarray(offset + 4, offset + 8).toString('ascii')
    if (type === 'IDAT') idats.push(buf.subarray(offset + 8, offset + 8 + len))
    offset += 12 + len
  }
  const raw = zlib.inflateSync(Buffer.concat(idats))
  const filterType = raw.readUInt8(0)
  // 생성기는 None(0) 필터를 쓰지만, PNG 표준 스캔라인 필터 0~4는 모두 허용한다.
  expect([0, 1, 2, 3, 4]).toContain(filterType)
  const channels = colorType === 6 ? 4 : 3
  const r = raw.readUInt8(1)
  const g = raw.readUInt8(2)
  const b = raw.readUInt8(3)
  const a = channels === 4 ? raw.readUInt8(4) : 255
  return { width, height, r, g, b, a }
}

describe('PWA 정적 아이콘', () => {
  test.each([
    ['public/icons/icon-192.png', 192, false],
    ['public/icons/icon-512.png', 512, false],
    ['public/icons/icon-maskable-512.png', 512, true],
    ['public/icons/apple-touch-icon-180.png', 180, true],
  ])('%s 크기 %dpx 및 불투명 배경(%s)', (relPath, size, opaqueCorner) => {
    const meta = readPngMeta(relPath)
    expect(meta.width).toBe(size)
    expect(meta.height).toBe(size)
    if (opaqueCorner) {
      expect([meta.r, meta.g, meta.b, meta.a]).toEqual([0x7c, 0x3a, 0xed, 255])
    }
  })
})

describe('index.html PWA 메타태그', () => {
  test('viewport-fit=cover, theme-color, apple-touch-icon 상대 경로 포함', () => {
    const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8')
    expect(html).toContain('viewport-fit=cover')
    expect(html).toContain('<meta name="theme-color" content="#7c3aed" />')
    expect(html).toContain('<meta name="mobile-web-app-capable" content="yes" />')
    expect(html).toContain('<meta name="apple-mobile-web-app-capable" content="yes" />')
    expect(html).toContain('<meta name="apple-mobile-web-app-status-bar-style" content="default" />')
    expect(html).toContain('<meta name="apple-mobile-web-app-title" content="배치해봄" />')
    expect(html).toContain('<link rel="apple-touch-icon" href="./icons/apple-touch-icon-180.png" />')
  })

  test('마운트 전 beforeinstallprompt 버퍼 슬롯을 둔다', () => {
    const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8')
    expect(html).toContain(INSTALL_PROMPT_BUFFER_KEY)
    expect(html).toContain("addEventListener('beforeinstallprompt'")
    expect(html).toContain("addEventListener('appinstalled'")
  })
})
