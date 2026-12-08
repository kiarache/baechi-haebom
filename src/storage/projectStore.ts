import type { LayoutVariant, Project, Rotation } from '../model/types'
import { isItemColor } from '../model/colors'
import {
  isDoorHinge,
  isItemKind,
  isValidClearance,
} from '../model/items'
import { MAX_LAYOUTS } from '../model/layouts'

export const STORAGE_KEY = 'baechi-haebom:project:v1'

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value)
}

function isRotation(value: unknown): value is Rotation {
  return value === 0 || value === 90 || value === 180 || value === 270
}

function isPoint(value: unknown): boolean {
  return isRecord(value) && isFiniteNumber(value.x) && isFiniteNumber(value.y)
}

// 저장된 축척 기준선: 두 점 좌표와 유한한 양수 길이(cm)가 모두 맞아야 한다.
function isCalibration(value: unknown): boolean {
  return (
    isRecord(value) &&
    isPoint(value.a) &&
    isPoint(value.b) &&
    isFiniteNumber(value.lengthCm) &&
    value.lengthCm > 0
  )
}

function isItem(value: unknown): boolean {
  if (!isRecord(value)) return false
  const colorValid = value.color === undefined || isItemColor(value.color)
  const kindValid = value.kind === undefined || isItemKind(value.kind)
  const clearanceValid =
    value.clearanceCm === undefined ||
    (isFiniteNumber(value.clearanceCm) && isValidClearance(value.clearanceCm))
  const hingeValid = value.hinge === undefined || isDoorHinge(value.hinge)
  return (
    colorValid &&
    kindValid &&
    clearanceValid &&
    hingeValid &&
    typeof value.id === 'string' &&
    typeof value.name === 'string' &&
    isFiniteNumber(value.wCm) &&
    isFiniteNumber(value.dCm) &&
    isFiniteNumber(value.xCm) &&
    isFiniteNumber(value.yCm) &&
    isRotation(value.rotation)
  )
}

function isLayoutVariant(value: unknown): value is LayoutVariant {
  if (!isRecord(value)) return false
  return (
    typeof value.id === 'string' &&
    value.id.trim() !== '' &&
    typeof value.name === 'string' &&
    value.name.trim() !== '' &&
    Array.isArray(value.items) &&
    value.items.every(isItem)
  )
}

// 저장된 값이 현재 스키마(version 1)와 맞는지 검사한다. 하나라도 어긋나면 null로 취급한다.
function isProject(value: unknown): value is Project {
  if (!isRecord(value)) return false
  if (value.version !== 1) return false
  if (!Array.isArray(value.items)) return false
  if (value.floorplan !== null) {
    if (!isRecord(value.floorplan)) return false
    if (typeof value.floorplan.imageDataUrl !== 'string') return false
    const { widthPx, heightPx } = value.floorplan
    if (!(isFiniteNumber(widthPx) && widthPx > 0 && isFiniteNumber(heightPx) && heightPx > 0)) return false
    const scale = value.floorplan.pxPerCm
    if (scale !== null && !(isFiniteNumber(scale) && scale > 0)) return false
    // calibration이 아예 없는 데이터는 이 필드가 생기기 전의 구버전 저장본이다.
    const calibration = value.floorplan.calibration
    if (calibration !== undefined && calibration !== null && !isCalibration(calibration)) return false
  }
  if (!value.items.every(isItem)) return false

  const { layouts, activeLayoutId } = value
  if (layouts === undefined) {
    // activeLayoutId만 있는 손상 데이터는 거부한다.
    return activeLayoutId === undefined
  }
  if (!Array.isArray(layouts)) return false
  if (layouts.length < 1 || layouts.length > MAX_LAYOUTS) return false
  if (!layouts.every(isLayoutVariant)) return false
  const ids = layouts.map(layout => layout.id)
  if (new Set(ids).size !== ids.length) return false
  return typeof activeLayoutId === 'string' && ids.includes(activeLayoutId)
}

// 구버전 저장본의 빠진 calibration을 null로 채우고, 배치안이 있으면 활성 배치안 items로 맞춘다.
function normalizeProject(project: Project): Project {
  const withCalibration =
    project.floorplan === null
      ? project
      : {
          ...project,
          floorplan: {
            ...project.floorplan,
            calibration: project.floorplan.calibration ?? null,
          },
        }
  if (withCalibration.layouts === undefined) return withCalibration
  const active = withCalibration.layouts.find(
    layout => layout.id === withCalibration.activeLayoutId,
  )
  if (active === undefined) return withCalibration
  return { ...withCalibration, items: active.items }
}

function isQuotaExceeded(error: unknown): boolean {
  return (
    typeof DOMException !== 'undefined' &&
    error instanceof DOMException &&
    error.name === 'QuotaExceededError'
  )
}

export function saveProject(
  p: Project,
): { ok: true } | { ok: false; reason: 'quota' | 'unavailable' } {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(p))
    return { ok: true }
  } catch (error) {
    return { ok: false, reason: isQuotaExceeded(error) ? 'quota' : 'unavailable' }
  }
}

export function loadProject(): Project | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw === null) return null
    const parsed: unknown = JSON.parse(raw)
    return isProject(parsed) ? normalizeProject(parsed) : null
  } catch {
    return null
  }
}
