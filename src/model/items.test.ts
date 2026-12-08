import { expect, test, vi } from 'vitest'
import {
  createItem,
  duplicateItem,
  footprintCm,
  isValidSize,
  newId,
  rotateItem,
  updateItem,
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

const baseItem = {
  ...createItem({ name: '책상', wCm: 120, dCm: 60 }, { xCm: 10, yCm: 20 }),
  id: 'item-1',
}

test('updateItem은 이름·가로·세로·색상을 반영한다', () => {
  const updated = updateItem(baseItem, {
    name: '  큰 책상  ',
    wCm: 140,
    dCm: 70,
    color: 'blue',
  })
  expect(updated).toMatchObject({
    name: '큰 책상',
    wCm: 140,
    dCm: 70,
    color: 'blue',
    xCm: 10,
    yCm: 20,
  })
})

test('updateItem은 빈 이름을 가구로 대체한다', () => {
  expect(
    updateItem(baseItem, { name: '   ', wCm: 120, dCm: 60, color: 'purple' }).name,
  ).toBe('가구')
})

test.each([
  [0, 60],
  [120, 1001],
  [Number.NaN, 60],
])('updateItem은 범위 밖 크기(%s×%s)면 원본 참조를 유지한다', (wCm, dCm) => {
  const updated = updateItem(baseItem, { name: '큰 책상', wCm, dCm, color: 'blue' })
  expect(updated).toBe(baseItem)
})

test('updateItem은 최종 값이 같으면 원본 참조를 유지한다', () => {
  const updated = updateItem(baseItem, {
    name: '책상',
    wCm: 120,
    dCm: 60,
    color: 'purple',
  })
  expect(updated).toBe(baseItem)
})
