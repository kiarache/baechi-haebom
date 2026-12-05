import { expect, test, vi } from 'vitest'
import {
  createItem,
  duplicateItem,
  footprintCm,
  isValidSize,
  newId,
  rotateItem,
} from './items'
import { FURNITURE_PRESETS } from './presets'

test('프리셋 5개, 모두 유효 크기', () => {
  expect(FURNITURE_PRESETS).toHaveLength(5)
  FURNITURE_PRESETS.forEach(p => expect(isValidSize(p.wCm, p.dCm)).toBe(true))
})
test('회전 순환', () => {
  let it = createItem({ name: '책상', wCm: 120, dCm: 60 }, { xCm: 0, yCm: 0 })
  const seen = [0, 90, 180, 270, 0].map(() => { const r = it.rotation; it = rotateItem(it); return r })
  expect(seen).toEqual([0, 90, 180, 270, 0])
})
test('90도면 점유 치수 교환', () => {
  const it = rotateItem(createItem({ name: '책상', wCm: 120, dCm: 60 }, { xCm: 0, yCm: 0 }))
  expect(footprintCm(it)).toEqual({ w: 60, d: 120 })
})
test('복제는 새 id, 20cm 이동', () => {
  const a = createItem({ name: 'x', wCm: 10, dCm: 10 }, { xCm: 100, yCm: 100 })
  const b = duplicateItem(a)
  expect(b.id).not.toBe(a.id)
  expect([b.xCm, b.yCm]).toEqual([120, 120])
})
test.each([[0, 10], [10, -1], [1001, 10], [NaN, 10]])('크기 %s×%s 무효', (w, d) => {
  expect(isValidSize(w, d)).toBe(false)
})
test('newId는 randomUUID가 없어도 고유 문자열', () => {
  vi.stubGlobal('crypto', {})
  const a = newId()
  const b = newId()
  expect(typeof a).toBe('string')
  expect(a.length).toBeGreaterThan(0)
  expect(a).not.toBe(b)
  vi.unstubAllGlobals()
})
