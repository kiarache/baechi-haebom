import type { Item, ItemColor, Rotation } from './types'
import { resolveItemColor } from './colors'

export type ItemUpdatePatch = {
  name: string
  wCm: number
  dCm: number
  color: ItemColor
}

export function newId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2)}`
}

export function createItem(
  spec: { name: string; wCm: number; dCm: number },
  at: { xCm: number; yCm: number },
): Item {
  return {
    id: newId(),
    name: spec.name,
    wCm: spec.wCm,
    dCm: spec.dCm,
    xCm: at.xCm,
    yCm: at.yCm,
    rotation: 0,
  }
}

export function rotateItem(item: Item): Item {
  return { ...item, rotation: ((item.rotation + 90) % 360) as Rotation }
}

export function duplicateItem(item: Item): Item {
  return { ...item, id: newId(), xCm: item.xCm + 20, yCm: item.yCm + 20 }
}

export function footprintCm(item: Item): { w: number; d: number } {
  return item.rotation === 90 || item.rotation === 270
    ? { w: item.dCm, d: item.wCm }
    : { w: item.wCm, d: item.dCm }
}

export function isValidSize(wCm: number, dCm: number): boolean {
  return (
    Number.isFinite(wCm) &&
    Number.isFinite(dCm) &&
    wCm >= 1 &&
    wCm <= 1000 &&
    dCm >= 1 &&
    dCm <= 1000
  )
}

// 인라인 수정 결과를 반영한다. 값이 그대로면 원본 참조를 유지해 Undo 항목이 쌓이지 않게 한다.
export function updateItem(item: Item, patch: ItemUpdatePatch): Item {
  if (!isValidSize(patch.wCm, patch.dCm)) return item
  const trimmed = patch.name.trim()
  const name = trimmed === '' ? '가구' : trimmed
  const color = resolveItemColor(patch.color)
  if (
    item.name === name &&
    item.wCm === patch.wCm &&
    item.dCm === patch.dCm &&
    resolveItemColor(item.color) === color
  ) {
    return item
  }
  return { ...item, name, wCm: patch.wCm, dCm: patch.dCm, color }
}
