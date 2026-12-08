import type { DoorHinge, Item, ItemColor, ItemKind, Rotation } from './types'
import { resolveItemColor } from './colors'

export const MIN_CLEARANCE_CM = 0
export const MAX_CLEARANCE_CM = 200
export const CLEARANCE_PRESETS = [0, 50, 60, 70, 90] as const

export type ItemUpdatePatch = {
  name: string
  wCm: number
  dCm: number
  color: ItemColor
  clearanceCm?: number
  hinge?: DoorHinge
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

export function createDoorItem(
  spec: { name: string; wCm: number; hinge?: DoorHinge },
  at: { xCm: number; yCm: number },
): Item {
  return {
    id: newId(),
    name: spec.name,
    wCm: spec.wCm,
    dCm: spec.wCm,
    xCm: at.xCm,
    yCm: at.yCm,
    rotation: 0,
    color: 'gray',
    kind: 'door',
    hinge: spec.hinge ?? 'left',
  }
}

export function isItemKind(value: unknown): value is ItemKind {
  return value === 'furniture' || value === 'door'
}

export function isDoorHinge(value: unknown): value is DoorHinge {
  return value === 'left' || value === 'right'
}

export function isValidClearance(cm: number): boolean {
  return Number.isFinite(cm) && cm >= MIN_CLEARANCE_CM && cm <= MAX_CLEARANCE_CM
}

export function resolveItemKind(item: Pick<Item, 'kind'>): ItemKind {
  return item.kind ?? 'furniture'
}

export function resolveClearanceCm(item: Pick<Item, 'kind' | 'clearanceCm'>): number {
  return resolveItemKind(item) === 'door' ? 0 : (item.clearanceCm ?? 0)
}

export function resolveDoorHinge(item: Pick<Item, 'hinge'>): DoorHinge {
  return item.hinge ?? 'left'
}

export function rotateItem(item: Item): Item {
  return { ...item, rotation: ((item.rotation + 90) % 360) as Rotation }
}

export function flipDoorHinge(item: Item): Item {
  if (resolveItemKind(item) !== 'door') return item
  return { ...item, hinge: resolveDoorHinge(item) === 'left' ? 'right' : 'left' }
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
  const trimmed = patch.name.trim()
  const name = trimmed === '' ? '가구' : trimmed
  const color = resolveItemColor(patch.color)

  if (resolveItemKind(item) === 'door') {
    if (!isValidSize(patch.wCm, patch.wCm)) return item
    const hinge = patch.hinge ?? resolveDoorHinge(item)
    if (
      item.name === name &&
      item.wCm === patch.wCm &&
      item.dCm === patch.wCm &&
      resolveItemColor(item.color) === color &&
      resolveDoorHinge(item) === hinge
    ) {
      return item
    }
    return { ...item, name, wCm: patch.wCm, dCm: patch.wCm, color, hinge }
  }

  if (!isValidSize(patch.wCm, patch.dCm)) return item
  const requestedClearance =
    patch.clearanceCm === undefined ? resolveClearanceCm(item) : patch.clearanceCm
  if (!isValidClearance(requestedClearance)) return item
  const nextClearance = requestedClearance === 0 ? undefined : requestedClearance
  if (
    item.name === name &&
    item.wCm === patch.wCm &&
    item.dCm === patch.dCm &&
    resolveItemColor(item.color) === color &&
    item.clearanceCm === nextClearance
  ) {
    return item
  }
  const next: Item = { ...item, name, wCm: patch.wCm, dCm: patch.dCm, color }
  if (nextClearance === undefined) delete next.clearanceCm
  else next.clearanceCm = nextClearance
  return next
}
