import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import {
  PDF_ERROR_MESSAGE,
  PDF_MAX_AREA_PX,
  PDF_MAX_SCALE,
  PDF_MAX_SIDE_PX,
  computePdfRenderScale,
  openPdfSession,
  pdfFileToDataUrl,
} from './pdfToImage'

const pdfjsMock = vi.hoisted(() => ({
  getDocument: vi.fn(),
  GlobalWorkerOptions: { workerSrc: '' },
}))

vi.mock('pdfjs-dist', () => pdfjsMock)

type FakePage = {
  getViewport: (options: { scale: number }) => { width: number; height: number }
  render: () => { promise: Promise<void> }
}

function makePage(baseW: number, baseH: number): FakePage {
  return {
    getViewport: ({ scale }) => ({ width: baseW * scale, height: baseH * scale }),
    render: () => ({ promise: Promise.resolve() }),
  }
}

let fillRect: ReturnType<typeof vi.fn>
let fillStyles: string[]
let toDataURL: ReturnType<typeof vi.fn>

beforeEach(() => {
  pdfjsMock.getDocument.mockReset()
  fillStyles = []
  fillRect = vi.fn()
  const context = { fillRect }
  // fillStyle 대입을 기록하기 위해 접근자 프로퍼티로 감싼다.
  Object.defineProperty(context, 'fillStyle', {
    get: () => fillStyles.at(-1) ?? '',
    set: value => {
      fillStyles.push(value)
    },
    configurable: true,
  })
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
    context as unknown as CanvasRenderingContext2D,
  )
  toDataURL = vi.fn(() => 'data:image/jpeg;base64,THUMB')
  vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockImplementation(
    toDataURL as unknown as HTMLCanvasElement['toDataURL'],
  )
})

afterEach(() => {
  vi.restoreAllMocks()
})

test('지원하지 않는 형식 거부', async () => {
  await expect(pdfFileToDataUrl(new File(['x'], 'a.txt', { type: 'text/plain' }))).rejects.toThrow(
    '지원하지 않는 파일 형식입니다.',
  )
})

describe('computePdfRenderScale', () => {
  test('A4는 최대 배율 3배를 쓰고 긴 변이 2526px 이하다', () => {
    const scale = computePdfRenderScale(595, 842)
    expect(scale).toBe(PDF_MAX_SCALE)
    expect(842 * scale).toBeLessThanOrEqual(2526)
  })

  test('A1 초대형 도면은 4096px과 16MP 면적 상한을 동시에 지킨다', () => {
    const scale = computePdfRenderScale(2400, 1800)
    expect(2400 * scale).toBeLessThanOrEqual(PDF_MAX_SIDE_PX)
    expect(1800 * scale).toBeLessThanOrEqual(PDF_MAX_SIDE_PX)
    expect(2400 * scale * (1800 * scale)).toBeLessThanOrEqual(PDF_MAX_AREA_PX)
  })

  test('극단적 파노라마도 긴 변 4096px을 넘지 않는다', () => {
    const scale = computePdfRenderScale(5000, 1000)
    expect(5000 * scale).toBeLessThanOrEqual(PDF_MAX_SIDE_PX)
  })

  test('0 이하 크기는 1배로 처리한다', () => {
    expect(computePdfRenderScale(0, 100)).toBe(1)
    expect(computePdfRenderScale(100, -1)).toBe(1)
  })
})

describe('openPdfSession', () => {
  test('지원하지 않는 형식은 getDocument 전에 거부한다', async () => {
    await expect(openPdfSession(new File(['x'], 'note.txt', { type: 'text/plain' }))).rejects.toThrow(
      '지원하지 않는 파일 형식입니다.',
    )
    expect(pdfjsMock.getDocument).not.toHaveBeenCalled()
  })

  test('PDF 열기에 실패하면 loadingTask를 정리하고 PDF 오류를 던진다', async () => {
    const destroy = vi.fn(async () => undefined)
    pdfjsMock.getDocument.mockReturnValue({
      promise: Promise.reject(new Error('broken')),
      destroy,
    })

    await expect(
      openPdfSession(new File(['%PDF'], 'plan.pdf', { type: 'application/pdf' })),
    ).rejects.toThrow(PDF_ERROR_MESSAGE)
    expect(destroy).toHaveBeenCalledTimes(1)
  })

  test('다중 페이지 세션은 썸네일·고해상도 렌더를 제공하고 destroy가 멱등이다', async () => {
    const destroy = vi.fn(async () => undefined)
    const getPage = vi.fn(async (pageNumber: number) =>
      pageNumber === 2 ? makePage(595, 842) : makePage(1190, 1684),
    )
    pdfjsMock.getDocument.mockReturnValue({
      promise: Promise.resolve({ numPages: 5, getPage }),
      destroy,
    })

    const session = await openPdfSession(
      new File(['%PDF'], 'plan.pdf', { type: 'application/pdf' }),
    )
    expect(session.pageCount).toBe(5)

    const thumbnail = await session.renderThumbnail(2)
    expect(getPage).toHaveBeenCalledWith(2)
    expect(thumbnail.dataUrl).toBe('data:image/jpeg;base64,THUMB')
    expect(Math.max(thumbnail.widthPx, thumbnail.heightPx)).toBeLessThanOrEqual(240)
    expect(fillStyles).toContain('#ffffff')
    expect(fillRect).toHaveBeenCalled()
    expect(toDataURL).toHaveBeenCalledWith('image/jpeg', 0.75)

    const rendered = await session.renderPage(3)
    expect(getPage).toHaveBeenCalledWith(3)
    expect(rendered.canvas).toBeInstanceOf(HTMLCanvasElement)
    expect(rendered.widthPx).toBe(rendered.canvas.width)
    expect(rendered.heightPx).toBe(rendered.canvas.height)
    expect(Math.max(rendered.widthPx, rendered.heightPx)).toBeLessThanOrEqual(PDF_MAX_SIDE_PX)

    await session.destroy()
    await session.destroy()
    expect(destroy).toHaveBeenCalledTimes(1)
  })
})
