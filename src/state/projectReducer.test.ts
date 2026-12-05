import { expect, test } from 'vitest'
import type { Project } from '../model/types'
import { createItem } from '../model/items'
import { initialState, projectReducer } from './projectReducer'

const withPlan = projectReducer(initialState, { type: 'setFloorplan', imageDataUrl: 'data:x', widthPx: 800, heightPx: 600 })
const calibration = { a: { x: 10, y: 20 }, b: { x: 110, y: 20 }, lengthCm: 100 }
test('평면도 설정 시 축척·축척 기준 초기화', () => {
  expect(withPlan.project.floorplan?.pxPerCm).toBeNull()
  expect(withPlan.project.floorplan?.calibration).toBeNull()
})
test('축척 재설정해도 가구 cm 유지', () => {
  const item = createItem({ name: '책상', wCm: 120, dCm: 60 }, { xCm: 50, yCm: 50 })
  let s = projectReducer(withPlan, { type: 'setScale', pxPerCm: 2, calibration })
  s = projectReducer(s, { type: 'addItem', item })
  s = projectReducer(s, { type: 'setScale', pxPerCm: 3, calibration })
  expect(s.project.items[0]).toEqual(item)
  expect(s.project.floorplan?.pxPerCm).toBe(3)
})
test('축척 설정 시 두 점과 길이를 함께 저장', () => {
  const s = projectReducer(withPlan, { type: 'setScale', pxPerCm: 2, calibration })
  expect(s.project.floorplan?.calibration).toEqual(calibration)
})
test('새 평면도를 올리면 축척 기준도 지운다', () => {
  let s = projectReducer(withPlan, { type: 'setScale', pxPerCm: 2, calibration })
  s = projectReducer(s, { type: 'setFloorplan', imageDataUrl: 'data:y', widthPx: 500, heightPx: 400 })
  expect(s.project.floorplan?.calibration).toBeNull()
  expect(s.project.floorplan?.pxPerCm).toBeNull()
})
test('추가하면 선택, 삭제하면 해제', () => {
  const item = createItem({ name: 'a', wCm: 10, dCm: 10 }, { xCm: 0, yCm: 0 })
  let s = projectReducer(withPlan, { type: 'addItem', item })
  expect(s.selectedId).toBe(item.id)
  s = projectReducer(s, { type: 'deleteItem', id: item.id })
  expect(s.selectedId).toBeNull()
  expect(s.project.items).toHaveLength(0)
})
test('없는 id 조작은 상태 그대로', () => {
  expect(projectReducer(withPlan, { type: 'rotateItem', id: 'nope' })).toBe(withPlan)
})
test('복제하면 items 길이 2, 선택은 원본이 아님', () => {
  const item = createItem({ name: '책상', wCm: 120, dCm: 60 }, { xCm: 10, yCm: 20 })
  let s = projectReducer(withPlan, { type: 'addItem', item })
  s = projectReducer(s, { type: 'duplicateItem', id: item.id })
  expect(s.project.items).toHaveLength(2)
  expect(s.selectedId).not.toBe(item.id)
})
test('이동하면 xCm·yCm만 바뀐다', () => {
  const item = createItem({ name: '책상', wCm: 120, dCm: 60 }, { xCm: 10, yCm: 20 })
  let s = projectReducer(withPlan, { type: 'addItem', item })
  s = projectReducer(s, { type: 'moveItem', id: item.id, xCm: 30, yCm: 40 })
  const moved = s.project.items[0]
  expect([moved.xCm, moved.yCm]).toEqual([30, 40])
  expect({ ...moved, xCm: item.xCm, yCm: item.yCm }).toEqual(item)
})
test('불러오면 프로젝트가 교체되고 선택이 해제된다', () => {
  const project: Project = {
    version: 1,
    floorplan: { imageDataUrl: 'data:y', widthPx: 400, heightPx: 300, pxPerCm: 2, calibration },
    items: [createItem({ name: '침대', wCm: 100, dCm: 200 }, { xCm: 1, yCm: 2 })],
  }
  let s = projectReducer(withPlan, {
    type: 'addItem',
    item: createItem({ name: 'a', wCm: 10, dCm: 10 }, { xCm: 0, yCm: 0 }),
  })
  s = projectReducer(s, { type: 'load', project })
  expect(s.project).toEqual(project)
  expect(s.selectedId).toBeNull()
})
test('새 평면도를 올리면 선택 해제, 가구는 유지', () => {
  const item = createItem({ name: 'a', wCm: 10, dCm: 10 }, { xCm: 0, yCm: 0 })
  let s = projectReducer(withPlan, { type: 'addItem', item })
  s = projectReducer(s, { type: 'setFloorplan', imageDataUrl: 'data:y', widthPx: 500, heightPx: 400 })
  expect(s.selectedId).toBeNull()
  expect(s.project.items).toHaveLength(1)
})
