import { expect, test, vi } from 'vitest'
import {
  CLEARANCE_PRESETS,
  MAX_CLEARANCE_CM,
  MIN_CLEARANCE_CM,
  createDoorItem,
  createItem,
  duplicateItem,
  flipDoorHinge,
  footprintCm,
  isDoorHinge,
  isItemKind,
  isValidClearance,
  isValidSize,
  newId,
  resolveClearanceCm,
  resolveDoorHinge,
  resolveItemKind,
  rotateItem,
  updateItem,
} from './items'
import { DOOR_PRESETS, FURNITURE_PRESETS } from './presets'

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

test('문 프리셋 2종과 여유 공간 상수를 제공한다', () => {
  expect(FURNITURE_PRESETS).toHaveLength(5)
  expect(DOOR_PRESETS).toHaveLength(2)
  DOOR_PRESETS.forEach(preset => expect(isValidSize(preset.wCm, preset.wCm)).toBe(true))
  expect(MIN_CLEARANCE_CM).toBe(0)
  expect(MAX_CLEARANCE_CM).toBe(200)
  expect(CLEARANCE_PRESETS).toEqual([0, 50, 60, 70, 90])
})

test('isValidClearance는 0~200 범위만 허용한다', () => {
  expect(isValidClearance(0)).toBe(true)
  expect(isValidClearance(60)).toBe(true)
  expect(isValidClearance(200)).toBe(true)
  expect(isValidClearance(-1)).toBe(false)
  expect(isValidClearance(201)).toBe(false)
  expect(isValidClearance(Number.NaN)).toBe(false)
  expect(isValidClearance(Number.POSITIVE_INFINITY)).toBe(false)
})

test('kind·hinge 판별과 해석 헬퍼가 기본값을 처리한다', () => {
  expect(isItemKind('door')).toBe(true)
  expect(isItemKind('furniture')).toBe(true)
  expect(isItemKind('window')).toBe(false)
  expect(isDoorHinge('left')).toBe(true)
  expect(isDoorHinge('right')).toBe(true)
  expect(isDoorHinge('center')).toBe(false)
  expect(resolveItemKind({})).toBe('furniture')
  expect(resolveItemKind({ kind: 'door' })).toBe('door')
  expect(resolveClearanceCm({})).toBe(0)
  expect(resolveClearanceCm({ clearanceCm: 60 })).toBe(60)
  expect(resolveClearanceCm({ kind: 'door', clearanceCm: 60 })).toBe(0)
  expect(resolveDoorHinge({})).toBe('left')
  expect(resolveDoorHinge({ hinge: 'right' })).toBe('right')
})

test('createDoorItem은 정사각형 문을 회색·좌경첩으로 만든다', () => {
  const door = createDoorItem({ name: '방문 열림', wCm: 80 }, { xCm: 10, yCm: 20 })
  expect(door).toMatchObject({
    name: '방문 열림',
    wCm: 80,
    dCm: 80,
    xCm: 10,
    yCm: 20,
    rotation: 0,
    color: 'gray',
    kind: 'door',
    hinge: 'left',
  })
  expect(createDoorItem({ name: '현관문', wCm: 90, hinge: 'right' }, { xCm: 0, yCm: 0 }).hinge).toBe(
    'right',
  )
})

test('flipDoorHinge는 문만 반전하고 일반 가구는 원본 참조를 반환한다', () => {
  const door = createDoorItem({ name: '방문 열림', wCm: 80 }, { xCm: 0, yCm: 0 })
  const flipped = flipDoorHinge(door)
  expect(flipped.hinge).toBe('right')
  expect(flipDoorHinge(flipped).hinge).toBe('left')
  expect(flipDoorHinge(baseItem)).toBe(baseItem)
})

test('updateItem은 가구 여유 공간을 반영하고 0이면 필드를 생략한다', () => {
  const withClearance = updateItem(baseItem, {
    name: '책상',
    wCm: 120,
    dCm: 60,
    color: 'purple',
    clearanceCm: 60,
  })
  expect(withClearance.clearanceCm).toBe(60)

  const cleared = updateItem(withClearance, {
    name: '책상',
    wCm: 120,
    dCm: 60,
    color: 'purple',
    clearanceCm: 0,
  })
  expect(cleared.clearanceCm).toBeUndefined()

  expect(
    updateItem(baseItem, {
      name: '책상',
      wCm: 120,
      dCm: 60,
      color: 'purple',
      clearanceCm: 0,
    }),
  ).toBe(baseItem)

  expect(
    updateItem(baseItem, {
      name: '책상',
      wCm: 120,
      dCm: 60,
      color: 'purple',
      clearanceCm: 201,
    }),
  ).toBe(baseItem)
  expect(
    updateItem(baseItem, {
      name: '책상',
      wCm: 120,
      dCm: 60,
      color: 'purple',
      clearanceCm: -1,
    }),
  ).toBe(baseItem)
})

test('updateItem은 문 폭을 정사각형으로 동기화하고 여유 공간을 저장하지 않는다', () => {
  const door = createDoorItem({ name: '방문 열림', wCm: 80 }, { xCm: 0, yCm: 0 })
  const updated = updateItem(door, {
    name: '현관문',
    wCm: 95,
    dCm: 60,
    color: 'gray',
    clearanceCm: 60,
  })
  expect(updated).toMatchObject({ name: '현관문', wCm: 95, dCm: 95, color: 'gray' })
  expect(updated.clearanceCm).toBeUndefined()
})
