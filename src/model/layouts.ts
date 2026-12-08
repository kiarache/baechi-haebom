import { newId } from './items'
import type { Item, LayoutVariant, Project } from './types'

export const DEFAULT_LAYOUT_ID = 'layout-1'
export const DEFAULT_LAYOUT_NAME = '배치안 1'
export const MAX_LAYOUTS = 5
export const MAX_LAYOUT_NAME_LENGTH = 24

// 레이아웃 정보가 없는 v1 프로젝트는 현재 items를 그대로 담은 기본 배치안 하나로 본다.
export function getProjectLayouts(project: Project): {
  layouts: LayoutVariant[]
  activeLayoutId: string
} {
  if (project.layouts === undefined || project.layouts.length === 0) {
    return {
      layouts: [{ id: DEFAULT_LAYOUT_ID, name: DEFAULT_LAYOUT_NAME, items: project.items }],
      activeLayoutId: DEFAULT_LAYOUT_ID,
    }
  }
  const active = project.layouts.find(layout => layout.id === project.activeLayoutId)
  return {
    layouts: project.layouts,
    activeLayoutId: active?.id ?? project.layouts[0].id,
  }
}

export function nextLayoutName(layouts: readonly LayoutVariant[]): string {
  let number = 1
  while (layouts.some(layout => layout.name === `배치안 ${number}`)) number += 1
  return `배치안 ${number}`
}

export function duplicateLayoutName(
  sourceName: string,
  layouts: readonly LayoutVariant[],
): string {
  const makeName = (index: number): string => {
    const suffix = index === 0 ? ' 복사' : ` 복사 ${index + 1}`
    const base = sourceName.slice(0, Math.max(0, MAX_LAYOUT_NAME_LENGTH - suffix.length)).trimEnd()
    return `${base}${suffix}`
  }
  let index = 0
  let candidate = makeName(index)
  while (layouts.some(layout => layout.name === candidate)) {
    index += 1
    candidate = makeName(index)
  }
  return candidate
}

export function cloneItemsWithNewIds(items: readonly Item[]): Item[] {
  return items.map(item => ({ ...item, id: newId() }))
}

export function sanitizeLayoutName(raw: string): string | null {
  const trimmed = raw.trim().slice(0, MAX_LAYOUT_NAME_LENGTH)
  return trimmed === '' ? null : trimmed
}
