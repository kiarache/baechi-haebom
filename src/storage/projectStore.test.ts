import { beforeEach, expect, test, vi } from 'vitest'
import type { Item, Project } from '../model/types'
import { createDoorItem } from '../model/items'
import { STORAGE_KEY, loadProject, saveProject } from './projectStore'

beforeEach(() => localStorage.clear())
const p: Project = { version: 1, floorplan: null, items: [] }
test('저장 후 불러오기', () => { expect(saveProject(p)).toEqual({ ok: true }); expect(loadProject()).toEqual(p) })
test('비어 있으면 null', () => { expect(loadProject()).toBeNull() })
test('깨진 JSON은 null', () => { localStorage.setItem(STORAGE_KEY, '{oops'); expect(loadProject()).toBeNull() })
test('버전 다르면 null', () => { localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...p, version: 2 })); expect(loadProject()).toBeNull() })
test('items가 배열이 아니면 null', () => { localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...p, items: 'x' })); expect(loadProject()).toBeNull() })
test('가구 요소가 깨졌으면 null', () => { localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...p, items: [{}] })); expect(loadProject()).toBeNull() })
test('회전값이 45면 null', () => {
  const bad = { id: 'a', name: 'x', wCm: 10, dCm: 10, xCm: 0, yCm: 0, rotation: 45 }
  localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...p, items: [bad] })); expect(loadProject()).toBeNull()
})
test('용량 초과는 quota', () => {
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new DOMException('full', 'QuotaExceededError') })
  expect(saveProject(p)).toEqual({ ok: false, reason: 'quota' })
  vi.restoreAllMocks()
})
test('기타 예외는 unavailable', () => {
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('denied') })
  expect(saveProject(p)).toEqual({ ok: false, reason: 'unavailable' })
  vi.restoreAllMocks()
})
test('평면도 축척이 숫자가 아니면 null', () => {
  const fp = { imageDataUrl: 'data:x', widthPx: 800, heightPx: 600, pxPerCm: 'x' }
  localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...p, floorplan: fp })); expect(loadProject()).toBeNull()
})
test('정상 평면도는 불러옴', () => {
  const ok: Project = { ...p, floorplan: { imageDataUrl: 'data:x', widthPx: 800, heightPx: 600, pxPerCm: 2, calibration: null } }
  saveProject(ok); expect(loadProject()).toEqual(ok)
})
test('평면도 폭이 0이면 null', () => {
  const fp = { imageDataUrl: 'data:x', widthPx: 0, heightPx: 600, pxPerCm: 2 }
  localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...p, floorplan: fp })); expect(loadProject()).toBeNull()
})
const calibration = { a: { x: 129.5, y: 840 }, b: { x: 408.5, y: 840 }, lengthCm: 370 }
test('calibration 없는 구버전 데이터는 null로 보정해 불러옴', () => {
  const fp = { imageDataUrl: 'data:x', widthPx: 800, heightPx: 600, pxPerCm: 2 }
  localStorage.setItem(STORAGE_KEY, JSON.stringify({ version: 1, floorplan: fp, items: [] }))
  expect(loadProject()?.floorplan).toEqual({ ...fp, calibration: null })
})
test('정상 calibration은 왕복 저장됨', () => {
  const ok: Project = { ...p, floorplan: { imageDataUrl: 'data:x', widthPx: 800, heightPx: 600, pxPerCm: 0.754, calibration } }
  expect(saveProject(ok)).toEqual({ ok: true })
  expect(loadProject()).toEqual(ok)
})
test('calibration lengthCm이 0이면 null', () => {
  const fp = { imageDataUrl: 'data:x', widthPx: 800, heightPx: 600, pxPerCm: 2, calibration: { ...calibration, lengthCm: 0 } }
  localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...p, floorplan: fp })); expect(loadProject()).toBeNull()
})
test('calibration 좌표가 유한수가 아니면 null', () => {
  const fp = { imageDataUrl: 'data:x', widthPx: 800, heightPx: 600, pxPerCm: 2, calibration: { ...calibration, a: { x: 'x', y: 0 } } }
  localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...p, floorplan: fp })); expect(loadProject()).toBeNull()
})

const validItem: Item = { id: 'a', name: '책상', wCm: 120, dCm: 60, xCm: 0, yCm: 0, rotation: 0 }

test('가구 색상은 왕복 저장된다', () => {
  const project: Project = { ...p, items: [{ ...validItem, color: 'blue' }] }
  expect(saveProject(project)).toEqual({ ok: true })
  expect(loadProject()).toEqual(project)
})

test('가구 색상이 잘못된 값이면 null', () => {
  localStorage.setItem(
    STORAGE_KEY,
    JSON.stringify({ ...p, items: [{ ...validItem, color: 'neon' }] }),
  )
  expect(loadProject()).toBeNull()
})

test('다중 배치안과 활성 배치안은 왕복 저장되고 items가 동기화된다', () => {
  const layouts = [
    { id: 'layout-1', name: '배치안 1', items: [validItem] },
    { id: 'layout-2', name: '배치안 2', items: [] },
  ]
  const project: Project = {
    version: 1,
    floorplan: null,
    items: [validItem],
    layouts,
    activeLayoutId: 'layout-2',
  }
  expect(saveProject(project)).toEqual({ ok: true })
  const loaded = loadProject()
  expect(loaded?.layouts).toEqual(layouts)
  expect(loaded?.activeLayoutId).toBe('layout-2')
  expect(loaded?.items).toEqual([])
})

test.each([
  ['빈 배열', { layouts: [] }],
  [
    '최대 개수 초과',
    {
      layouts: Array.from({ length: 6 }, (_, index) => ({
        id: `layout-${index + 1}`,
        name: `배치안 ${index + 1}`,
        items: [],
      })),
      activeLayoutId: 'layout-1',
    },
  ],
  [
    '중복 id',
    {
      layouts: [
        { id: 'dup', name: '배치안 1', items: [] },
        { id: 'dup', name: '배치안 2', items: [] },
      ],
      activeLayoutId: 'dup',
    },
  ],
  [
    '빈 이름',
    {
      layouts: [{ id: 'layout-1', name: '', items: [] }],
      activeLayoutId: 'layout-1',
    },
  ],
  [
    'activeLayoutId 불일치',
    {
      layouts: [{ id: 'layout-1', name: '배치안 1', items: [] }],
      activeLayoutId: 'missing',
    },
  ],
  ['layouts 없이 activeLayoutId만 존재', { activeLayoutId: 'layout-1' }],
])('손상된 배치안(%s)은 null', (_label, override) => {
  localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...p, ...override }))
  expect(loadProject()).toBeNull()
})

test('가구 여유 공간과 문 속성은 왕복 저장된다', () => {
  const furniture: Item = { ...validItem, clearanceCm: 60 }
  const door = createDoorItem(
    { name: '방문 열림', wCm: 80, hinge: 'right' },
    { xCm: 10, yCm: 20 },
  )
  const project: Project = { ...p, items: [furniture, door] }
  expect(saveProject(project)).toEqual({ ok: true })
  expect(loadProject()).toEqual(project)
})

test.each([
  ['여유 공간 음수', { clearanceCm: -1 }],
  ['여유 공간 초과', { clearanceCm: 201 }],
  ['잘못된 kind', { kind: 'window' }],
  ['잘못된 hinge', { hinge: 'center' }],
])('손상된 가구 속성(%s)은 null', (_label, override) => {
  localStorage.setItem(
    STORAGE_KEY,
    JSON.stringify({ ...p, items: [{ ...validItem, ...override }] }),
  )
  expect(loadProject()).toBeNull()
})
