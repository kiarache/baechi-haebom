import { describe, expect, test } from 'vitest'
import { createItem } from './items'
import {
  DEFAULT_LAYOUT_ID,
  DEFAULT_LAYOUT_NAME,
  MAX_LAYOUT_NAME_LENGTH,
  cloneItemsWithNewIds,
  duplicateLayoutName,
  getProjectLayouts,
  nextLayoutName,
  sanitizeLayoutName,
} from './layouts'
import type { LayoutVariant, Project } from './types'

function item(name: string, id: string) {
  return { ...createItem({ name, wCm: 100, dCm: 50 }, { xCm: 10, yCm: 20 }), id }
}

describe('getProjectLayouts', () => {
  test('layouts가 없는 v1 프로젝트는 기본 배치안 하나로 해석한다', () => {
    const items = [item('책상', 'a')]
    const project: Project = { version: 1, floorplan: null, items }
    expect(getProjectLayouts(project)).toEqual({
      layouts: [{ id: DEFAULT_LAYOUT_ID, name: DEFAULT_LAYOUT_NAME, items }],
      activeLayoutId: DEFAULT_LAYOUT_ID,
    })
  })

  test('activeLayoutId가 없거나 불일치하면 첫 배치안으로 보정한다', () => {
    const layouts: LayoutVariant[] = [
      { id: 'layout-1', name: '배치안 1', items: [] },
      { id: 'layout-2', name: '배치안 2', items: [] },
    ]
    expect(
      getProjectLayouts({ version: 1, floorplan: null, items: [], layouts }).activeLayoutId,
    ).toBe('layout-1')
    expect(
      getProjectLayouts({
        version: 1,
        floorplan: null,
        items: [],
        layouts,
        activeLayoutId: 'missing',
      }).activeLayoutId,
    ).toBe('layout-1')
  })
})

describe('배치안 이름 헬퍼', () => {
  test('nextLayoutName은 가장 작은 미사용 번호를 고른다', () => {
    const layouts: LayoutVariant[] = [
      { id: '1', name: '배치안 1', items: [] },
      { id: '3', name: '배치안 3', items: [] },
    ]
    expect(nextLayoutName(layouts)).toBe('배치안 2')
  })

  test('duplicateLayoutName은 복사 접미사와 중복 번호를 붙이고 24자로 제한한다', () => {
    const one: LayoutVariant[] = [{ id: '1', name: '배치안 1', items: [] }]
    expect(duplicateLayoutName('배치안 1', one)).toBe('배치안 1 복사')

    const two: LayoutVariant[] = [
      { id: '1', name: '배치안 1', items: [] },
      { id: '2', name: '배치안 1 복사', items: [] },
    ]
    expect(duplicateLayoutName('배치안 1', two)).toBe('배치안 1 복사 2')

    const longName = '가'.repeat(24)
    const result = duplicateLayoutName(longName, [])
    expect(result.length).toBeLessThanOrEqual(MAX_LAYOUT_NAME_LENGTH)
    expect(result.endsWith(' 복사')).toBe(true)
  })

  test('sanitizeLayoutName은 공백을 거부하고 24자로 자른다', () => {
    expect(sanitizeLayoutName('   ')).toBeNull()
    expect(sanitizeLayoutName('  창가 배치  ')).toBe('창가 배치')
    expect(sanitizeLayoutName('가'.repeat(30))).toBe('가'.repeat(MAX_LAYOUT_NAME_LENGTH))
  })
})

describe('cloneItemsWithNewIds', () => {
  test('가구 속성은 유지하고 id만 모두 새로 만든다', () => {
    const source = [item('책상', 'a'), item('침대', 'b')]
    const cloned = cloneItemsWithNewIds(source)
    expect(cloned).toHaveLength(2)
    cloned.forEach((copy, index) => {
      expect(copy.id).not.toBe(source[index].id)
      expect({ ...copy, id: source[index].id }).toEqual(source[index])
    })
    expect(new Set(cloned.map(copy => copy.id)).size).toBe(2)
  })
})
