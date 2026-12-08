import type { Rotation } from '../model/types'
import { fitWithin, MAX_SIDE_PX } from './loadImage'

export type QuarterRotation = Rotation

export type NormalizedRect = { x: number; y: number; w: number; h: number }

export type CropHandle = 'move' | 'nw' | 'ne' | 'sw' | 'se' | 'n' | 's' | 'w' | 'e'

export type PixelRect = { sx: number; sy: number; sw: number; sh: number }

export type PreparedFloorplan = { dataUrl: string; widthPx: number; heightPx: number }

export const FULL_CROP: NormalizedRect = { x: 0, y: 0, w: 1, h: 1 }
export const MIN_CROP_RATIO = 0.05
export const PREVIEW_MAX_SIDE_PX = 1200

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

export function rotateQuarter(current: QuarterRotation, delta: -90 | 90): QuarterRotation {
  return ((current + delta + 360) % 360) as QuarterRotation
}

export function rotatedDimensions(
  srcW: number,
  srcH: number,
  rotation: QuarterRotation,
): { w: number; h: number } {
  return rotation === 90 || rotation === 270 ? { w: srcH, h: srcW } : { w: srcW, h: srcH }
}

function clampRect(rect: NormalizedRect): NormalizedRect {
  const w = clamp(rect.w, 0, 1)
  const h = clamp(rect.h, 0, 1)
  return {
    x: clamp(rect.x, 0, 1 - w),
    y: clamp(rect.y, 0, 1 - h),
    w,
    h,
  }
}

export function rotateCropRect(rect: NormalizedRect, delta: -90 | 90): NormalizedRect {
  if (delta === 90) {
    return clampRect({
      x: 1 - (rect.y + rect.h),
      y: rect.x,
      w: rect.h,
      h: rect.w,
    })
  }
  return clampRect({
    x: rect.y,
    y: 1 - (rect.x + rect.w),
    w: rect.h,
    h: rect.w,
  })
}

export function resizeCropRect(
  start: NormalizedRect,
  handle: CropHandle,
  dx: number,
  dy: number,
): NormalizedRect {
  if (handle === 'move') {
    return {
      x: clamp(start.x + dx, 0, 1 - start.w),
      y: clamp(start.y + dy, 0, 1 - start.h),
      w: start.w,
      h: start.h,
    }
  }

  const left = start.x
  const top = start.y
  const right = start.x + start.w
  const bottom = start.y + start.h
  let nextLeft = left
  let nextTop = top
  let nextRight = right
  let nextBottom = bottom

  if (handle.includes('w')) nextLeft = clamp(left + dx, 0, right - MIN_CROP_RATIO)
  if (handle.includes('e')) nextRight = clamp(right + dx, left + MIN_CROP_RATIO, 1)
  if (handle.includes('n')) nextTop = clamp(top + dy, 0, bottom - MIN_CROP_RATIO)
  if (handle.includes('s')) nextBottom = clamp(bottom + dy, top + MIN_CROP_RATIO, 1)

  return {
    x: nextLeft,
    y: nextTop,
    w: nextRight - nextLeft,
    h: nextBottom - nextTop,
  }
}

export function computeCropPixelRect(
  rotatedW: number,
  rotatedH: number,
  crop: NormalizedRect,
): PixelRect {
  const sx = Math.max(0, Math.min(rotatedW - 1, Math.round(crop.x * rotatedW)))
  const sy = Math.max(0, Math.min(rotatedH - 1, Math.round(crop.y * rotatedH)))
  const sw = Math.max(1, Math.min(rotatedW - sx, Math.round(crop.w * rotatedW)))
  const sh = Math.max(1, Math.min(rotatedH - sy, Math.round(crop.h * rotatedH)))
  return { sx, sy, sw, sh }
}

export function computeOutputDimensions(
  srcW: number,
  srcH: number,
  rotation: QuarterRotation,
  crop: NormalizedRect,
): { w: number; h: number } {
  const rotated = rotatedDimensions(srcW, srcH, rotation)
  const pixel = computeCropPixelRect(rotated.w, rotated.h, crop)
  return fitWithin(pixel.sw, pixel.sh, MAX_SIDE_PX)
}

export function isFullCrop(crop: NormalizedRect): boolean {
  return crop.x <= 1e-4 && crop.y <= 1e-4 && crop.w >= 1 - 1e-4 && crop.h >= 1 - 1e-4
}

// 회전 후 원본 좌표계에서 잘라낼 영역을 화면 좌표계로 옮기는 원점 이동과 회전을 적용한다.
export function applyQuarterRotationTransform(
  ctx: CanvasRenderingContext2D,
  srcW: number,
  srcH: number,
  rotation: QuarterRotation,
): void {
  if (rotation === 0) return
  if (rotation === 90) {
    ctx.translate(srcH, 0)
    ctx.rotate(Math.PI / 2)
    return
  }
  if (rotation === 180) {
    ctx.translate(srcW, srcH)
    ctx.rotate(Math.PI)
    return
  }
  ctx.translate(0, srcW)
  ctx.rotate((Math.PI * 3) / 2)
}

// 원본 해상도에서 회전·자르기·축소를 출력 캔버스 한 장에 한 번에 적용한다.
export function exportPreparedFloorplan(
  source: CanvasImageSource,
  srcW: number,
  srcH: number,
  rotation: QuarterRotation,
  crop: NormalizedRect,
): PreparedFloorplan {
  const rotated = rotatedDimensions(srcW, srcH, rotation)
  const pixel = computeCropPixelRect(rotated.w, rotated.h, crop)
  const out = fitWithin(pixel.sw, pixel.sh, MAX_SIDE_PX)

  const canvas = document.createElement('canvas')
  canvas.width = out.w
  canvas.height = out.h
  const ctx = canvas.getContext('2d')
  if (ctx === null) throw new Error('이미지를 처리할 수 없습니다.')

  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, out.w, out.h)
  ctx.scale(out.w / pixel.sw, out.h / pixel.sh)
  ctx.translate(-pixel.sx, -pixel.sy)
  applyQuarterRotationTransform(ctx, srcW, srcH, rotation)
  ctx.drawImage(source, 0, 0, srcW, srcH)

  return { dataUrl: canvas.toDataURL('image/jpeg', 0.85), widthPx: out.w, heightPx: out.h }
}

// 화면 표시용 미리보기 캔버스에 회전된 원본을 맞춰 그린다.
export function renderRotatedPreview(
  canvas: HTMLCanvasElement,
  source: CanvasImageSource,
  srcW: number,
  srcH: number,
  rotation: QuarterRotation,
  maxSidePx: number = PREVIEW_MAX_SIDE_PX,
): { widthPx: number; heightPx: number } {
  const rotated = rotatedDimensions(srcW, srcH, rotation)
  const out = fitWithin(rotated.w, rotated.h, maxSidePx)
  canvas.width = out.w
  canvas.height = out.h
  const ctx = canvas.getContext('2d')
  if (ctx === null) throw new Error('이미지를 처리할 수 없습니다.')

  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, out.w, out.h)
  ctx.scale(out.w / rotated.w, out.h / rotated.h)
  applyQuarterRotationTransform(ctx, srcW, srcH, rotation)
  ctx.drawImage(source, 0, 0, srcW, srcH)
  return { widthPx: out.w, heightPx: out.h }
}
