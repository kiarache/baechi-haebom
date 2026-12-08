import type { ReactElement } from 'react'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import type { Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { FULL_CROP } from '../floorplan/cropTransform'
import type { PreparedFloorplan } from '../floorplan/cropTransform'
import type { LoadedImage } from '../floorplan/loadImage'
import type { PdfSession } from '../floorplan/pdfToImage'
import { FloorplanPrepModal } from './FloorplanPrepModal'
import type { PrepSource } from './FloorplanPrepModal'

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

let container: HTMLDivElement
let root: Root | null = null

function mount(element: ReactElement) {
  act(() => {
    root = createRoot(container)
    root.render(element)
  })
}

async function flushAsyncWork() {
  for (let index = 0; index < 6; index += 1) {
    await act(async () => {
      await new Promise(resolve => setTimeout(resolve, 0))
    })
  }
}

function findButton(label: string): HTMLButtonElement {
  const button = Array.from(container.querySelectorAll('button')).find(
    candidate => candidate.textContent === label,
  )
  if (!(button instanceof HTMLButtonElement)) throw new Error(`button not found: ${label}`)
  return button
}

function hasButton(label: string): boolean {
  return Array.from(container.querySelectorAll('button')).some(
    candidate => candidate.textContent === label,
  )
}

function click(button: HTMLButtonElement) {
  act(() => {
    button.click()
  })
}

function makePdfSession(pageCount: number) {
  const renderThumbnail = vi.fn(async (pageNumber: number) => ({
    dataUrl: `data:image/jpeg;base64,THUMB${pageNumber}`,
    widthPx: 120,
    heightPx: 160,
  }))
  const renderPage = vi.fn(async (pageNumber: number) => ({
    canvas: document.createElement('canvas'),
    widthPx: 1000 + pageNumber,
    heightPx: 1400 + pageNumber,
  }))
  const session: PdfSession = {
    pageCount,
    renderThumbnail,
    renderPage,
    destroy: vi.fn(async () => undefined),
  }
  return { session, renderThumbnail, renderPage }
}

function makeImage(widthPx = 1600, heightPx = 800): LoadedImage {
  return {
    source: {} as HTMLImageElement,
    widthPx,
    heightPx,
    cleanup: vi.fn(),
  }
}

function modalProps(source: PrepSource) {
  return {
    source,
    onApply: vi.fn(),
    onCancel: vi.fn(),
    exportFloorplan: vi.fn(() => ({
      dataUrl: 'data:image/jpeg;base64,OUT',
      widthPx: 800,
      heightPx: 1600,
    })),
    renderPreview: vi.fn(),
  }
}

beforeEach(() => {
  container = document.createElement('div')
  document.body.appendChild(container)
})

afterEach(() => {
  act(() => {
    root?.unmount()
  })
  root = null
  container.remove()
  vi.restoreAllMocks()
})

describe('FloorplanPrepModal PDF 페이지 선택', () => {
  test('다중 PDF는 8쪽 배치로 렌더하고 이전/다음 이동 시 캐시를 재사용한다', async () => {
    const { session, renderThumbnail } = makePdfSession(12)
    mount(<FloorplanPrepModal {...modalProps({ kind: 'pdf', session, initialPage: null })} />)
    await flushAsyncWork()

    expect(container.querySelector('[role="dialog"]')).not.toBeNull()
    expect(container.querySelector('[role="dialog"]')?.getAttribute('aria-modal')).toBe('true')
    expect(container.textContent).toContain('1–8 / 12쪽')
    expect(renderThumbnail.mock.calls.map(call => call[0])).toEqual([1, 2, 3, 4, 5, 6, 7, 8])
    expect(findButton('이전').disabled).toBe(true)
    expect(findButton('다음').disabled).toBe(false)

    click(findButton('다음'))
    await flushAsyncWork()
    expect(container.textContent).toContain('9–12 / 12쪽')
    expect(renderThumbnail.mock.calls.map(call => call[0])).toEqual([
      1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12,
    ])

    click(findButton('이전'))
    await flushAsyncWork()
    expect(container.textContent).toContain('1–8 / 12쪽')
    expect(renderThumbnail).toHaveBeenCalledTimes(12)
  })

  test('페이지 번호를 입력해 바로 열고 다른 페이지로 복귀한다', async () => {
    const { session, renderPage } = makePdfSession(12)
    mount(<FloorplanPrepModal {...modalProps({ kind: 'pdf', session, initialPage: null })} />)
    await flushAsyncWork()

    const input = container.querySelector('input[aria-label="페이지 번호"]')
    if (!(input instanceof HTMLInputElement)) throw new Error('page number input not found')
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set
    act(() => {
      setter?.call(input, '10')
      input.dispatchEvent(new Event('input', { bubbles: true }))
    })

    click(findButton('열기'))
    await flushAsyncWork()

    expect(renderPage).toHaveBeenCalledWith(10)
    expect(hasButton('이 도면 사용')).toBe(true)
    expect(hasButton('다른 페이지')).toBe(true)

    click(findButton('다른 페이지'))
    await flushAsyncWork()
    expect(container.textContent).toContain('1–8 / 12쪽')
    expect(hasButton('열기')).toBe(true)
  })

  test('배치를 넘긴 뒤 늦게 끝난 이전 배치 썸네일이 현재 화면을 덮어쓰지 않는다', async () => {
    const resolvers: Array<() => void> = []
    const renderThumbnail = vi.fn(
      (pageNumber: number) =>
        new Promise<{ dataUrl: string; widthPx: number; heightPx: number }>(resolve => {
          resolvers.push(() =>
            resolve({
              dataUrl: `data:image/jpeg;base64,THUMB${pageNumber}`,
              widthPx: 120,
              heightPx: 160,
            }),
          )
        }),
    )
    const session: PdfSession = {
      pageCount: 12,
      renderThumbnail,
      renderPage: vi.fn(),
      destroy: vi.fn(async () => undefined),
    }
    mount(<FloorplanPrepModal {...modalProps({ kind: 'pdf', session, initialPage: null })} />)

    click(findButton('다음'))
    expect(container.textContent).toContain('9–12 / 12쪽')

    while (resolvers.length > 0) {
      const resolveNext = resolvers.shift()
      resolveNext?.()
      await flushAsyncWork()
    }

    expect(container.textContent).toContain('9–12 / 12쪽')
    expect(container.querySelector('img[alt="9쪽 미리보기"]')).not.toBeNull()
  })
})

describe('FloorplanPrepModal 편집', () => {
  test('자르기 영역과 8개 핸들에 접근성 라벨이 있다', async () => {
    const image = makeImage()
    mount(<FloorplanPrepModal {...modalProps({ kind: 'image', image })} />)
    await flushAsyncWork()

    const cropBox = container.querySelector('.crop-box')
    expect(cropBox?.getAttribute('aria-label')).toBe('자르기 영역 이동')

    const handles = Array.from(container.querySelectorAll('.crop-handle'))
    expect(handles).toHaveLength(8)
    const labelsByClass = Object.fromEntries(
      handles.map(handle => [handle.className, handle.getAttribute('aria-label')]),
    )
    expect(labelsByClass['crop-handle crop-handle-nw']).toBe('왼쪽 위 모서리 조절')
    expect(labelsByClass['crop-handle crop-handle-n']).toBe('위쪽 변 조절')
    expect(labelsByClass['crop-handle crop-handle-ne']).toBe('오른쪽 위 모서리 조절')
    expect(labelsByClass['crop-handle crop-handle-e']).toBe('오른쪽 변 조절')
    expect(labelsByClass['crop-handle crop-handle-se']).toBe('오른쪽 아래 모서리 조절')
    expect(labelsByClass['crop-handle crop-handle-s']).toBe('아래쪽 변 조절')
    expect(labelsByClass['crop-handle crop-handle-sw']).toBe('왼쪽 아래 모서리 조절')
    expect(labelsByClass['crop-handle crop-handle-w']).toBe('왼쪽 변 조절')
  })

  test('이미지는 페이지 선택 없이 편집 단계로 열리고 회전·적용·취소·Esc가 동작한다', async () => {
    const image = makeImage()
    const props = modalProps({ kind: 'image', image })
    mount(<FloorplanPrepModal {...props} />)
    await flushAsyncWork()

    expect(hasButton('다른 페이지')).toBe(false)
    expect(container.textContent).toContain('출력 1600 × 800px')
    expect(findButton('영역 초기화').disabled).toBe(true)

    click(findButton('↻ 오른쪽 90°'))
    expect(container.textContent).toContain('출력 800 × 1600px')
    expect(findButton('영역 초기화').disabled).toBe(true)

    click(findButton('이 도면 사용'))
    expect(props.exportFloorplan).toHaveBeenCalledWith(
      image.source,
      1600,
      800,
      90,
      FULL_CROP,
    )
    const prepared = (props.exportFloorplan as unknown as { mock: { results: Array<{ value: PreparedFloorplan }> } })
      .mock.results[0].value
    expect(props.onApply).toHaveBeenCalledWith(prepared)

    click(findButton('취소'))
    expect(props.onCancel).toHaveBeenCalledTimes(1)

    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    })
    expect(props.onCancel).toHaveBeenCalledTimes(2)
  })
})
