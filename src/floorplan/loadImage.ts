import type { Gray } from './ticks'
import { toGray } from './ticks'

export const MAX_SIDE_PX = 2000

const ALLOWED_TYPES = ['image/png', 'image/jpeg', 'image/webp']

// 비율을 유지하면서 긴 변을 max 이하로 줄인다. 확대는 하지 않고 픽셀은 정수로 반올림한다.
export function fitWithin(w: number, h: number, max: number): { w: number; h: number } {
  const longest = Math.max(w, h)
  if (longest <= max) return { w: Math.round(w), h: Math.round(h) }
  const ratio = max / longest
  return { w: Math.round(w * ratio), h: Math.round(h * ratio) }
}

// 평면도 이미지를 축소해 JPEG dataURL로 만든다. 투명 PNG/PDF가 검게 나오지 않도록 흰 배경을 먼저 칠한다.
export function canvasToFloorplan(
  src: CanvasImageSource,
  w: number,
  h: number,
): { dataUrl: string; widthPx: number; heightPx: number } {
  const size = fitWithin(w, h, MAX_SIDE_PX)
  const canvas = document.createElement('canvas')
  canvas.width = size.w
  canvas.height = size.h
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('이미지를 처리할 수 없습니다.')
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, size.w, size.h)
  ctx.drawImage(src, 0, 0, size.w, size.h)
  return { dataUrl: canvas.toDataURL('image/jpeg', 0.85), widthPx: size.w, heightPx: size.h }
}

// 저장된 평면도 dataURL을 눈금 탐색용 회색조 이미지로 바꾼다. 좌표는 이미지 px 그대로다.
export async function dataUrlToGray(
  dataUrl: string,
  widthPx: number,
  heightPx: number,
): Promise<Gray> {
  const image = new Image()
  image.src = dataUrl
  await image.decode()
  const canvas = document.createElement('canvas')
  canvas.width = widthPx
  canvas.height = heightPx
  const context = canvas.getContext('2d', { willReadFrequently: true })
  if (context === null) throw new Error('이미지를 처리할 수 없습니다.')
  context.drawImage(image, 0, 0, widthPx, heightPx)
  return toGray(context.getImageData(0, 0, widthPx, heightPx))
}

export async function imageFileToDataUrl(
  file: File,
): Promise<{ dataUrl: string; widthPx: number; heightPx: number }> {
  if (!ALLOWED_TYPES.includes(file.type)) throw new Error('지원하지 않는 파일 형식입니다.')
  const objectUrl = URL.createObjectURL(file)
  try {
    const img = new Image()
    img.src = objectUrl
    try {
      await img.decode()
    } catch {
      throw new Error('이미지를 열 수 없습니다.')
    }
    return canvasToFloorplan(img, img.naturalWidth, img.naturalHeight)
  } finally {
    URL.revokeObjectURL(objectUrl)
  }
}
