import type { OcrWord } from './autoScale'

// tesseract.js는 이 함수 안에서만 동적으로 불러와 메인 번들에서 빼 둔다.
// 첫 호출 때 엔진 wasm(약 2.9MB)·eng 데이터(약 5.2MB)를 CDN에서 받는다.
const WHITELIST = '0123456789'
const BBOX_KEYS = ['x0', 'y0', 'x1', 'y1'] as const

type Bbox = { x0: number; y0: number; x1: number; y1: number }

function restoreBbox(bbox: Bbox, heightPx: number): Bbox {
  // 시계 방향 90° 회전: 원본 (x, y) → 회전 (H−1−y, x). 역변환: 회전 (u, v) → 원본 (v, H−1−u).
  const corners = [
    { x: bbox.y0, y: heightPx - 1 - bbox.x0 },
    { x: bbox.y0, y: heightPx - 1 - bbox.x1 },
    { x: bbox.y1, y: heightPx - 1 - bbox.x0 },
    { x: bbox.y1, y: heightPx - 1 - bbox.x1 },
  ]
  let x0 = Number.POSITIVE_INFINITY
  let y0 = Number.POSITIVE_INFINITY
  let x1 = Number.NEGATIVE_INFINITY
  let y1 = Number.NEGATIVE_INFINITY
  for (const corner of corners) {
    x0 = Math.min(x0, corner.x)
    y0 = Math.min(y0, corner.y)
    x1 = Math.max(x1, corner.x)
    y1 = Math.max(y1, corner.y)
  }
  return { x0, y0, x1, y1 }
}

function isBbox(value: unknown): value is Bbox {
  if (value === null || typeof value !== 'object') return false
  const record: Record<string, unknown> = value as Record<string, unknown>
  return BBOX_KEYS.every(key => Number.isFinite(record[key]) && typeof record[key] === 'number')
}

// 시계 방향으로 90° 돌린 캔버스를 만든다. 세로로 쓴 치수 숫자를 가로로 읽기 위해서다.
async function rotateClockwise(
  imageDataUrl: string,
  widthPx: number,
  heightPx: number,
): Promise<HTMLCanvasElement> {
  const image = new Image()
  image.src = imageDataUrl
  await image.decode()
  const canvas = document.createElement('canvas')
  canvas.width = heightPx
  canvas.height = widthPx
  const context = canvas.getContext('2d')
  if (context === null) throw new Error('이미지를 회전할 수 없습니다.')
  context.translate(heightPx, 0)
  context.rotate(Math.PI / 2)
  context.drawImage(image, 0, 0, widthPx, heightPx)
  return canvas
}

type Worker = Awaited<ReturnType<typeof import('tesseract.js').createWorker>>

function collectWords(
  blocks: { paragraphs: { lines: { words: { text: string; confidence: number; bbox: Bbox }[] }[] }[] }[] | null,
  vertical: boolean,
  heightPx: number,
): OcrWord[] {
  const words: OcrWord[] = []
  for (const block of blocks ?? []) {
    for (const paragraph of block.paragraphs) {
      for (const line of paragraph.lines) {
        for (const word of line.words) {
          if (word.text.trim() === '' || !isBbox(word.bbox)) continue
          words.push({
            text: word.text,
            confidence: word.confidence,
            bbox: vertical ? restoreBbox(word.bbox, heightPx) : word.bbox,
            vertical,
          })
        }
      }
    }
  }
  return words
}

// 도면 이미지에서 치수 숫자 후보를 읽는다. 원본 이미지와 시계 방향 90° 회전 이미지를
// 차례로 인식하고, 회전 이미지의 bbox는 원본 좌표로 되돌려 vertical=true로 표시한다.
export async function readDimensionNumbers(
  imageDataUrl: string,
  widthPx: number,
  heightPx: number,
): Promise<OcrWord[]> {
  const { createWorker, PSM } = await import('tesseract.js')
  let worker: Worker | null = null
  try {
    worker = await createWorker('eng')
    await worker.setParameters({
      tessedit_char_whitelist: WHITELIST,
      tessedit_pageseg_mode: PSM.SPARSE_TEXT,
    })
    const horizontal = await worker.recognize(imageDataUrl, {}, { blocks: true })
    const rotatedCanvas = await rotateClockwise(imageDataUrl, widthPx, heightPx)
    const vertical = await worker.recognize(rotatedCanvas, {}, { blocks: true })
    return [
      ...collectWords(horizontal.data.blocks, false, heightPx),
      ...collectWords(vertical.data.blocks, true, heightPx),
    ]
  } finally {
    if (worker !== null) await worker.terminate().catch(() => undefined)
  }
}
