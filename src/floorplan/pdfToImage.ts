import { getDocument, GlobalWorkerOptions } from 'pdfjs-dist'
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import { canvasToFloorplan, fitWithin } from './loadImage'
import { classifyFloorplanFile, UNSUPPORTED_FILE_MESSAGE } from './fileInput'

GlobalWorkerOptions.workerSrc = workerUrl

export const PDF_ERROR_MESSAGE =
  'PDF를 열 수 없습니다. 암호가 걸렸거나 손상된 파일일 수 있습니다.'
export const PDF_TARGET_LONG_SIDE_PX = 3000
export const PDF_MAX_SIDE_PX = 4096
export const PDF_MAX_AREA_PX = 16_000_000
export const PDF_THUMBNAIL_MAX_SIDE_PX = 240
export const PDF_MAX_SCALE = 3
export const PDF_MIN_SCALE = 2

export type PdfThumbnail = { dataUrl: string; widthPx: number; heightPx: number }
export type RenderedPdfPage = { canvas: HTMLCanvasElement; widthPx: number; heightPx: number }
export type PdfSession = {
  pageCount: number
  renderThumbnail: (pageNumber: number, maxSidePx?: number) => Promise<PdfThumbnail>
  renderPage: (pageNumber: number) => Promise<RenderedPdfPage>
  destroy: () => Promise<void>
}

// 편집용 PDF 렌더 배율. 긴 변·면적·최대 배율 상한을 동시에 지킨다(iOS 캔버스 면적 한도 고려).
export function computePdfRenderScale(baseW: number, baseH: number): number {
  if (baseW <= 0 || baseH <= 0) return 1
  const longest = Math.max(baseW, baseH)
  const area = baseW * baseH
  const desired = Math.min(
    PDF_MAX_SCALE,
    Math.max(PDF_MIN_SCALE, PDF_TARGET_LONG_SIDE_PX / longest),
  )
  const safeCap = Math.min(PDF_MAX_SIDE_PX / longest, Math.sqrt(PDF_MAX_AREA_PX / area))
  return Math.min(desired, safeCap)
}

function fillWhite(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
  const ctx = canvas.getContext('2d')
  if (ctx === null) throw new Error('이미지를 처리할 수 없습니다.')
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  return ctx
}

export async function openPdfSession(file: File): Promise<PdfSession> {
  if (classifyFloorplanFile(file) !== 'pdf') throw new Error(UNSUPPORTED_FILE_MESSAGE)

  let loadingTask: ReturnType<typeof getDocument> | undefined
  try {
    const data = new Uint8Array(await file.arrayBuffer())
    loadingTask = getDocument({ data })
    const pdf = await loadingTask.promise
    if (pdf.numPages < 1) throw new Error(PDF_ERROR_MESSAGE)

    const task = loadingTask
    let destroyed = false
    const destroy = async () => {
      if (destroyed) return
      destroyed = true
      await task.destroy()
    }

    const renderThumbnail = async (
      pageNumber: number,
      maxSidePx: number = PDF_THUMBNAIL_MAX_SIDE_PX,
    ): Promise<PdfThumbnail> => {
      const page = await pdf.getPage(pageNumber)
      const base = page.getViewport({ scale: 1 })
      const fitted = fitWithin(base.width, base.height, maxSidePx)
      const viewport = page.getViewport({ scale: fitted.w / base.width })
      const canvas = document.createElement('canvas')
      canvas.width = Math.floor(viewport.width)
      canvas.height = Math.floor(viewport.height)
      fillWhite(canvas)
      await page.render({ canvas, viewport }).promise
      return {
        dataUrl: canvas.toDataURL('image/jpeg', 0.75),
        widthPx: canvas.width,
        heightPx: canvas.height,
      }
    }

    const renderPage = async (pageNumber: number): Promise<RenderedPdfPage> => {
      const page = await pdf.getPage(pageNumber)
      const base = page.getViewport({ scale: 1 })
      const viewport = page.getViewport({ scale: computePdfRenderScale(base.width, base.height) })
      const canvas = document.createElement('canvas')
      canvas.width = Math.floor(viewport.width)
      canvas.height = Math.floor(viewport.height)
      fillWhite(canvas)
      await page.render({ canvas, viewport }).promise
      return { canvas, widthPx: canvas.width, heightPx: canvas.height }
    }

    return { pageCount: pdf.numPages, renderThumbnail, renderPage, destroy }
  } catch {
    await loadingTask?.destroy()
    throw new Error(PDF_ERROR_MESSAGE)
  }
}

// PDF 첫 페이지를 흰 배경의 축소된 JPEG dataURL로 만든다.
export async function pdfFileToDataUrl(
  file: File,
): Promise<{ dataUrl: string; widthPx: number; heightPx: number }> {
  const session = await openPdfSession(file)
  try {
    const page = await session.renderPage(1)
    return canvasToFloorplan(page.canvas, page.widthPx, page.heightPx)
  } finally {
    await session.destroy()
  }
}
