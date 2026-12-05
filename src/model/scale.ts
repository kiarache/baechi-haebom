import type { Point } from './types'

function isPositiveFinite(value: number): boolean {
  return Number.isFinite(value) && value > 0
}

export function computePxPerCm(a: Point, b: Point, lengthCm: number): number {
  const distancePx = Math.hypot(b.x - a.x, b.y - a.y)
  if (!isPositiveFinite(distancePx) || !isPositiveFinite(lengthCm)) {
    throw new RangeError('거리와 길이는 유한한 양수여야 합니다.')
  }
  return distancePx / lengthCm
}

export function cmToPx(cm: number, pxPerCm: number): number {
  return cm * pxPerCm
}

export function pxToCm(px: number, pxPerCm: number): number {
  return px / pxPerCm
}
