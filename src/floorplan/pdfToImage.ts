import { getDocument, GlobalWorkerOptions } from 'pdfjs-dist'
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import { canvasToFloorplan } from './loadImage'

GlobalWorkerOptions.workerSrc = workerUrl

const PDF_ERROR_MESSAGE = 'PDF를 열 수 없습니다. 암호가 걸렸거나 손상된 파일일 수 있습니다.'

function isPdfFile(file: File): boolean {
  return file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')
}

// PDF 첫 페이지를 흰 배경의 축소된 JPEG dataURL로 만든다.
export async function pdfFileToDataUrl(
  file: File,
): Promise<{ dataUrl: string; widthPx: number; heightPx: number }> {
  if (!isPdfFile(file)) throw new Error('지원하지 않는 파일 형식입니다.')

  let loadingTask: ReturnType<typeof getDocument> | undefined
  try {
    const data = new Uint8Array(await file.arrayBuffer())
    loadingTask = getDocument({ data })
    const pdf = await loadingTask.promise
    const page = await pdf.getPage(1)
    const viewport = page.getViewport({ scale: 2 })
    const canvas = document.createElement('canvas')
    canvas.width = Math.floor(viewport.width)
    canvas.height = Math.floor(viewport.height)
    // pdfjs-dist v6의 RenderParameters는 canvas 필수(canvasContext는 선택)이므로 canvas를 넘긴다.
    await page.render({ canvas, viewport }).promise
    return canvasToFloorplan(canvas, canvas.width, canvas.height)
  } catch {
    throw new Error(PDF_ERROR_MESSAGE)
  } finally {
    await loadingTask?.destroy()
  }
}
