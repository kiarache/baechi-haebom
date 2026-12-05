import type { Item, Rotation } from './types'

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
