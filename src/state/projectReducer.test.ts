import { expect, test } from 'vitest'
import type { Project } from '../model/types'
import { createDoorItem, createItem } from '../model/items'
import { MAX_LAYOUTS, getProjectLayouts } from '../model/layouts'
import { MAX_HISTORY, initialState, projectReducer } from './projectReducer'
import type { State } from './projectReducer'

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

test('새 평면도를 올리면 선택 해제, 가구는 유지', () => {
  const item = createItem({ name: 'a', wCm: 10, dCm: 10 }, { xCm: 0, yCm: 0 })
  let s = projectReducer(withPlan, { type: 'addItem', item })
  s = projectReducer(s, { type: 'setFloorplan', imageDataUrl: 'data:y', widthPx: 500, heightPx: 400 })
  expect(s.selectedId).toBeNull()
  expect(s.project.items).toHaveLength(1)
})

function withItem() {
  const item = createItem({ name: '책상', wCm: 120, dCm: 60 }, { xCm: 10, yCm: 20 })
  return { item, state: projectReducer(withPlan, { type: 'addItem', item }) }
}

function activeLayoutItems(state: State) {
  const { layouts, activeLayoutId } = getProjectLayouts(state.project)
  return layouts.find(layout => layout.id === activeLayoutId)?.items ?? []
}

test('updateItem은 값을 바꾸고 히스토리에 기록한다', () => {
  const { item, state } = withItem()
  const next = projectReducer(state, {
    type: 'updateItem',
    id: item.id,
    patch: { name: '큰 책상', wCm: 140, dCm: 70, color: 'blue' },
  })
  expect(next.project.items[0]).toMatchObject({
    name: '큰 책상',
    wCm: 140,
    dCm: 70,
    color: 'blue',
  })
  expect(next.past).toHaveLength(2)
})

test('updateItem은 없는 id·변경 없음·잘못된 크기면 상태 참조를 유지한다', () => {
  const { item, state } = withItem()
  const patch = { name: '큰 책상', wCm: 140, dCm: 70, color: 'blue' } as const
  expect(projectReducer(state, { type: 'updateItem', id: 'nope', patch })).toBe(state)
  expect(
    projectReducer(state, {
      type: 'updateItem',
      id: item.id,
      patch: { name: '책상', wCm: 120, dCm: 60, color: 'purple' },
    }),
  ).toBe(state)
  expect(
    projectReducer(state, {
      type: 'updateItem',
      id: item.id,
      patch: { ...patch, wCm: 0 },
    }),
  ).toBe(state)
})

test('moveItem은 같은 좌표면 상태 참조를 유지한다', () => {
  const { item, state } = withItem()
  expect(
    projectReducer(state, {
      type: 'moveItem',
      id: item.id,
      xCm: item.xCm,
      yCm: item.yCm,
    }),
  ).toBe(state)
})

test('addLayout은 빈 배치안을 추가·활성화하고 최대 5개를 지킨다', () => {
  const { state } = withItem()
  const next = projectReducer(state, { type: 'addLayout' })
  const layouts = next.project.layouts ?? []
  expect(layouts).toHaveLength(2)
  expect(layouts[1]).toMatchObject({ name: '배치안 2', items: [] })
  expect(next.project.activeLayoutId).toBe(layouts[1].id)
  expect(next.project.items).toEqual([])
  expect(next.selectedId).toBeNull()
  expect(next.past).toHaveLength(2)

  let full = next
  while ((full.project.layouts ?? []).length < MAX_LAYOUTS) {
    full = projectReducer(full, { type: 'addLayout' })
  }
  expect(full.project.layouts).toHaveLength(MAX_LAYOUTS)
  expect(projectReducer(full, { type: 'addLayout' })).toBe(full)
})

test('duplicateLayout은 현재 배치안을 새 id로 복제하고 원본과 독립시킨다', () => {
  const { item, state } = withItem()
  const next = projectReducer(state, { type: 'duplicateLayout' })
  const layouts = next.project.layouts ?? []
  expect(layouts).toHaveLength(2)
  const copy = layouts[1]
  expect(copy.name).toBe('배치안 1 복사')
  expect(copy.items).toHaveLength(1)
  expect(copy.items[0].id).not.toBe(item.id)
  expect(next.project.activeLayoutId).toBe(copy.id)
  expect(next.project.items).toEqual(copy.items)

  let switched = projectReducer(next, { type: 'switchLayout', id: layouts[0].id })
  const original = switched.project.items[0]
  switched = projectReducer(switched, {
    type: 'updateItem',
    id: original.id,
    patch: { name: '원본 수정', wCm: 130, dCm: 60, color: 'green' },
  })
  const copyAfter = (switched.project.layouts ?? []).find(layout => layout.id === copy.id)
  expect(copyAfter?.items[0]).toMatchObject({ name: '책상', wCm: 120 })
})

test('switchLayout은 items를 바꾸고 선택을 해제하되 히스토리를 남기지 않는다', () => {
  const { state } = withItem()
  const added = projectReducer(state, { type: 'addLayout' })
  const layouts = added.project.layouts ?? []
  const first = layouts[0]
  const pastBefore = added.past
  const switched = projectReducer(added, { type: 'switchLayout', id: first.id })
  expect(switched.project.activeLayoutId).toBe(first.id)
  expect(switched.project.items).toEqual(first.items)
  expect(switched.selectedId).toBeNull()
  expect(switched.past).toBe(pastBefore)
})

test('renameLayout은 이름을 바꾸고 공백·동일 이름은 무시한다', () => {
  const { state } = withItem()
  const renamed = projectReducer(state, {
    type: 'renameLayout',
    id: 'layout-1',
    name: '창가 배치',
  })
  const layouts = renamed.project.layouts ?? []
  expect(layouts).toHaveLength(1)
  expect(layouts[0]).toMatchObject({ id: 'layout-1', name: '창가 배치' })
  expect(layouts[0].items).toEqual(state.project.items)
  expect(renamed.project.activeLayoutId).toBe('layout-1')
  expect(
    projectReducer(renamed, { type: 'renameLayout', id: 'layout-1', name: '   ' }),
  ).toBe(renamed)
  expect(
    projectReducer(renamed, { type: 'renameLayout', id: 'layout-1', name: '창가 배치' }),
  ).toBe(renamed)
  expect(
    projectReducer(renamed, { type: 'renameLayout', id: 'nope', name: '다른 이름' }),
  ).toBe(renamed)
})

test('deleteLayout은 이전 배치안을 활성화하고 최소 1개를 지킨다', () => {
  const { state } = withItem()
  const added = projectReducer(state, { type: 'addLayout' })
  const layouts = added.project.layouts ?? []
  const secondId = layouts[1].id
  const deleted = projectReducer(added, { type: 'deleteLayout', id: secondId })
  expect(deleted.project.layouts).toHaveLength(1)
  expect(deleted.project.activeLayoutId).toBe(layouts[0].id)
  expect(deleted.project.items).toEqual(layouts[0].items)
  expect(deleted.selectedId).toBeNull()
  expect(projectReducer(deleted, { type: 'deleteLayout', id: layouts[0].id })).toBe(deleted)
})

test('배치안이 활성화되면 가구 편집이 활성 배치안 items와 동기화된다', () => {
  let s = projectReducer(withItem().state, { type: 'addLayout' })
  const assertSynced = (state: State) => {
    expect(state.project.items).toEqual(activeLayoutItems(state))
  }
  assertSynced(s)

  const added = createItem({ name: '의자', wCm: 50, dCm: 50 }, { xCm: 5, yCm: 5 })
  s = projectReducer(s, { type: 'addItem', item: added })
  assertSynced(s)
  s = projectReducer(s, { type: 'moveItem', id: added.id, xCm: 90, yCm: 100 })
  assertSynced(s)
  s = projectReducer(s, { type: 'rotateItem', id: added.id })
  assertSynced(s)
  s = projectReducer(s, {
    type: 'updateItem',
    id: added.id,
    patch: { name: '큰 의자', wCm: 60, dCm: 60, color: 'pink' },
  })
  assertSynced(s)
  s = projectReducer(s, { type: 'deleteItem', id: added.id })
  assertSynced(s)
})

test('undo/redo는 역순 복원·재적용하고 새 편집 시 future를 비운다', () => {
  const item = createItem({ name: '책상', wCm: 120, dCm: 60 }, { xCm: 10, yCm: 20 })
  let s = projectReducer(initialState, { type: 'addItem', item })
  s = projectReducer(s, { type: 'moveItem', id: item.id, xCm: 50, yCm: 60 })
  s = projectReducer(s, {
    type: 'updateItem',
    id: item.id,
    patch: { name: '큰 책상', wCm: 140, dCm: 70, color: 'blue' },
  })
  s = projectReducer(s, { type: 'deleteItem', id: item.id })
  expect(s.project.items).toHaveLength(0)

  s = projectReducer(s, { type: 'undo' })
  expect(s.project.items[0]).toMatchObject({ name: '큰 책상', xCm: 50, yCm: 60 })
  s = projectReducer(s, { type: 'undo' })
  expect(s.project.items[0]).toMatchObject({ name: '책상', wCm: 120, xCm: 50, yCm: 60 })
  s = projectReducer(s, { type: 'undo' })
  expect(s.project.items[0]).toMatchObject({ xCm: 10, yCm: 20 })
  s = projectReducer(s, { type: 'undo' })
  expect(s.project.items).toHaveLength(0)
  expect(s.past).toHaveLength(0)

  s = projectReducer(s, { type: 'redo' })
  expect(s.project.items[0]).toMatchObject({ xCm: 10, yCm: 20 })
  s = projectReducer(s, { type: 'redo' })
  expect(s.project.items[0]).toMatchObject({ xCm: 50, yCm: 60 })
  s = projectReducer(s, { type: 'redo' })
  expect(s.project.items[0]).toMatchObject({ name: '큰 책상', wCm: 140, color: 'blue' })
  s = projectReducer(s, { type: 'redo' })
  expect(s.project.items).toHaveLength(0)

  s = projectReducer(s, { type: 'undo' })
  expect(s.future).toHaveLength(1)
  s = projectReducer(s, {
    type: 'addItem',
    item: createItem({ name: '의자', wCm: 50, dCm: 50 }, { xCm: 0, yCm: 0 }),
  })
  expect(s.future).toHaveLength(0)
})

test('deleteLayout을 undo하면 삭제된 배치안과 가구가 복구된다', () => {
  const added = projectReducer(withItem().state, { type: 'addLayout' })
  const layouts = added.project.layouts ?? []
  const deleted = projectReducer(added, { type: 'deleteLayout', id: layouts[1].id })
  const undone = projectReducer(deleted, { type: 'undo' })
  expect(undone.project.layouts).toHaveLength(2)
  expect(undone.project.activeLayoutId).toBe(layouts[1].id)
  expect(undone.project.items).toEqual(layouts[1].items)
})

test('히스토리는 MAX_HISTORY(50)단계까지만 보관한다', () => {
  const item = createItem({ name: '책상', wCm: 120, dCm: 60 }, { xCm: 0, yCm: 0 })
  let s = projectReducer(initialState, { type: 'addItem', item })
  for (let index = 1; index <= 55; index += 1) {
    s = projectReducer(s, { type: 'moveItem', id: item.id, xCm: index, yCm: index })
  }
  expect(s.past).toHaveLength(MAX_HISTORY)
})

test('setFloorplan과 load는 히스토리를 초기화한다', () => {
  const { item, state } = withItem()
  let s = projectReducer(state, { type: 'moveItem', id: item.id, xCm: 50, yCm: 60 })
  s = projectReducer(s, { type: 'undo' })
  expect(s.future.length).toBeGreaterThan(0)

  const withPlanAgain = projectReducer(s, {
    type: 'setFloorplan',
    imageDataUrl: 'data:z',
    widthPx: 400,
    heightPx: 300,
  })
  expect(withPlanAgain.past).toEqual([])
  expect(withPlanAgain.future).toEqual([])

  const loaded = projectReducer(s, { type: 'load', project: s.project })
  expect(loaded.past).toEqual([])
  expect(loaded.future).toEqual([])
})

test('undo/redo 후 selectedId는 items에 없으면 null, 있으면 유지된다', () => {
  const item = createItem({ name: '책상', wCm: 120, dCm: 60 }, { xCm: 0, yCm: 0 })
  let s = projectReducer(initialState, { type: 'addItem', item })
  s = projectReducer(s, { type: 'moveItem', id: item.id, xCm: 30, yCm: 40 })
  expect(s.selectedId).toBe(item.id)

  s = projectReducer(s, { type: 'undo' })
  expect(s.project.items[0].id).toBe(item.id)
  expect(s.selectedId).toBe(item.id)

  s = projectReducer(s, { type: 'undo' })
  expect(s.project.items).toHaveLength(0)
  expect(s.selectedId).toBeNull()

  s = projectReducer(s, { type: 'redo' })
  expect(s.project.items).toHaveLength(1)
  expect(s.selectedId).toBeNull()
})

test('flipDoorHinge는 문을 반전하고 Undo로 복구한다', () => {
  const door = createDoorItem({ name: '방문 열림', wCm: 80 }, { xCm: 0, yCm: 0 })
  let s = projectReducer(withPlan, { type: 'addItem', item: door })
  s = projectReducer(s, { type: 'flipDoorHinge', id: door.id })
  expect(s.project.items[0].hinge).toBe('right')
  expect(s.past).toHaveLength(2)

  s = projectReducer(s, { type: 'undo' })
  expect(s.project.items[0].hinge).toBe('left')
})

test('flipDoorHinge는 일반 가구·없는 id면 상태 참조를 유지한다', () => {
  const { item, state } = withItem()
  expect(projectReducer(state, { type: 'flipDoorHinge', id: item.id })).toBe(state)
  expect(projectReducer(state, { type: 'flipDoorHinge', id: 'nope' })).toBe(state)
})
