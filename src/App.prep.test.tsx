import { act } from 'react'
import { createRoot } from 'react-dom/client'
import type { Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import App from './App'
import { FULL_CROP } from './floorplan/cropTransform'
import { STORAGE_KEY } from './storage/projectStore'

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const mocks = vi.hoisted(() => ({
  loadImageFile: vi.fn(),
  openPdfSession: vi.fn(),
  exportPreparedFloorplan: vi.fn(),
  renderRotatedPreview: vi.fn(),
}))

vi.mock('./floorplan/loadImage', async importOriginal => {
  const actual = await importOriginal<typeof import('./floorplan/loadImage')>()
  return { ...actual, loadImageFile: mocks.loadImageFile }
})

vi.mock('./floorplan/pdfToImage', () => ({ openPdfSession: mocks.openPdfSession }))

vi.mock('./floorplan/cropTransform', async importOriginal => {
  const actual = await importOriginal<typeof import('./floorplan/cropTransform')>()
  return {
    ...actual,
    exportPreparedFloorplan: mocks.exportPreparedFloorplan,
    renderRotatedPreview: mocks.renderRotatedPreview,
  }
})

vi.mock('./floorplan/ocr', () => ({ readDimensionNumbers: vi.fn() }))

const SEEDED_IMAGE = 'data:image/png;base64,SEED'
const NEW_IMAGE = 'data:image/jpeg;base64,NEW'
const UNSUPPORTED_MESSAGE = '지원하지 않는 파일 형식입니다.'
const DROP_MESSAGE = '평면도 이미지 또는 PDF를 놓아 주세요'

let container: HTMLDivElement
let root: Root | null = null

function seedProject(items: unknown[] = []) {
  localStorage.setItem(
    STORAGE_KEY,
    JSON.stringify({
      version: 1,
      floorplan: {
        imageDataUrl: SEEDED_IMAGE,
        widthPx: 1000,
        heightPx: 800,
        pxPerCm: 2,
        calibration: null,
      },
      items,
    }),
  )
}

function savedProject() {
  return JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}')
}

function mountApp() {
  act(() => {
    root = createRoot(container)
    root.render(<App />)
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

function click(button: HTMLButtonElement) {
  act(() => {
    button.click()
  })
}

function statusText(): string {
  return container.querySelector('.top-bar-status')?.textContent ?? ''
}

function makeLoadedImage(cleanup = vi.fn(), widthPx = 1600, heightPx = 900) {
  return { source: {} as HTMLImageElement, widthPx, heightPx, cleanup }
}

function uploadFile(file: File) {
  const input = container.querySelector('input[type="file"]')
  if (!(input instanceof HTMLInputElement)) throw new Error('file input not found')
  Object.defineProperty(input, 'files', { configurable: true, value: [file] })
  act(() => {
    input.dispatchEvent(new Event('change', { bubbles: true }))
  })
}

function firePaste(
  data: { items?: unknown[]; files?: File[] },
  target: EventTarget = window,
): Event {
  const event = new Event('paste', { bubbles: true, cancelable: true })
  Object.defineProperty(event, 'clipboardData', {
    value: { items: data.items ?? [], files: data.files ?? [] },
  })
  act(() => {
    target.dispatchEvent(event)
  })
  return event
}

function fireDrag(
  target: EventTarget,
  type: string,
  dataTransfer: { types?: string[]; files?: File[] },
): Event {
  const event = new Event(type, { bubbles: true, cancelable: true })
  Object.defineProperty(event, 'dataTransfer', {
    value: { types: dataTransfer.types ?? [], files: dataTransfer.files ?? [] },
  })
  act(() => {
    target.dispatchEvent(event)
  })
  return event
}

function pressKey(key: string) {
  act(() => {
    window.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }))
  })
}

function makePdfSession(pageCount: number) {
  const page = {
    canvas: document.createElement('canvas'),
    widthPx: 2000,
    heightPx: 3000,
  }
  const renderPage = vi.fn(async () => page)
  return {
    page,
    session: {
      pageCount,
      renderPage,
      renderThumbnail: vi.fn(async () => ({
        dataUrl: 'data:image/jpeg;base64,THUMB',
        widthPx: 120,
        heightPx: 160,
      })),
      destroy: vi.fn(async () => undefined),
    },
  }
}

beforeEach(() => {
  localStorage.clear()
  container = document.createElement('div')
  document.body.appendChild(container)
  mocks.loadImageFile.mockReset()
  mocks.openPdfSession.mockReset()
  mocks.exportPreparedFloorplan.mockReset()
  mocks.renderRotatedPreview.mockReset()
})

afterEach(() => {
  act(() => {
    root?.unmount()
  })
  root = null
  container.remove()
  vi.restoreAllMocks()
})

describe('App 도면 준비 통합', () => {
  test('이미지 업로드 취소는 기존 평면도·축척·가구를 보존하고 cleanup을 호출한다', async () => {
    seedProject([
      {
        id: 'item-1',
        name: '싱글 침대',
        wCm: 100,
        dCm: 200,
        xCm: 10,
        yCm: 10,
        rotation: 0,
      },
    ])
    const cleanup = vi.fn()
    mocks.loadImageFile.mockResolvedValue(makeLoadedImage(cleanup))
    mountApp()
    await flushAsyncWork()

    uploadFile(new File(['x'], 'plan.png', { type: 'image/png' }))
    await flushAsyncWork()
    expect(container.textContent).toContain('도면 준비')

    click(findButton('취소'))
    await flushAsyncWork()

    expect(container.textContent).not.toContain('도면 준비')
    expect(cleanup).toHaveBeenCalledTimes(1)
    const saved = savedProject()
    expect(saved.floorplan.imageDataUrl).toBe(SEEDED_IMAGE)
    expect(saved.floorplan.pxPerCm).toBe(2)
    expect(saved.items).toHaveLength(1)
  })

  test('이 도면 사용 확정 시 평면도가 교체되고 축척이 초기화된다', async () => {
    seedProject()
    const cleanup = vi.fn()
    mocks.loadImageFile.mockResolvedValue(makeLoadedImage(cleanup))
    mocks.exportPreparedFloorplan.mockReturnValue({
      dataUrl: NEW_IMAGE,
      widthPx: 1200,
      heightPx: 900,
    })
    mountApp()
    await flushAsyncWork()

    uploadFile(new File(['x'], 'plan.png', { type: 'image/png' }))
    await flushAsyncWork()
    click(findButton('이 도면 사용'))
    await flushAsyncWork()

    expect(container.textContent).not.toContain('도면 준비')
    expect(cleanup).toHaveBeenCalledTimes(1)
    expect(mocks.exportPreparedFloorplan).toHaveBeenCalledWith(
      expect.anything(),
      1600,
      900,
      0,
      FULL_CROP,
    )
    const saved = savedProject()
    expect(saved.floorplan.imageDataUrl).toBe(NEW_IMAGE)
    expect(saved.floorplan.widthPx).toBe(1200)
    expect(saved.floorplan.heightPx).toBe(900)
    expect(saved.floorplan.pxPerCm).toBeNull()
  })

  test('1쪽 PDF는 바로 편집 단계로 열리고 취소 시 세션을 정리한다', async () => {
    seedProject()
    const { session } = makePdfSession(1)
    mocks.openPdfSession.mockResolvedValue(session)
    mountApp()
    await flushAsyncWork()

    uploadFile(new File(['%PDF'], 'plan.pdf', { type: 'application/pdf' }))
    await flushAsyncWork()

    expect(session.renderPage).toHaveBeenCalledWith(1)
    expect(container.textContent).toContain('이 도면 사용')
    expect(container.textContent).not.toContain('열기')

    click(findButton('취소'))
    await flushAsyncWork()
    expect(session.destroy).toHaveBeenCalledTimes(1)
  })

  test('다중 PDF는 페이지 선택 단계로 열리고 취소 시 세션을 정리한다', async () => {
    seedProject()
    const { session } = makePdfSession(3)
    mocks.openPdfSession.mockResolvedValue(session)
    mountApp()
    await flushAsyncWork()

    uploadFile(new File(['%PDF'], 'plan.pdf', { type: 'application/pdf' }))
    await flushAsyncWork()

    expect(container.textContent).toContain('1–3 / 3쪽')
    expect(session.renderPage).not.toHaveBeenCalled()

    click(findButton('취소'))
    await flushAsyncWork()
    expect(session.destroy).toHaveBeenCalledTimes(1)
  })

  test('클립보드 이미지 파일을 붙여넣으면 모달이 열린다', async () => {
    seedProject()
    const cleanup = vi.fn()
    mocks.loadImageFile.mockResolvedValue(makeLoadedImage(cleanup))
    mountApp()
    await flushAsyncWork()

    const file = new File(['x'], 'clip.png', { type: 'image/png' })
    const event = firePaste({ items: [{ kind: 'file', getAsFile: () => file }] })
    await flushAsyncWork()

    expect(event.defaultPrevented).toBe(true)
    expect(mocks.loadImageFile).toHaveBeenCalledWith(file)
    expect(container.textContent).toContain('도면 준비')
  })

  test('입력 요소에 포커스된 붙여넣기와 텍스트만 붙여넣기는 가로채지 않는다', async () => {
    seedProject()
    mountApp()
    await flushAsyncWork()

    const input = container.querySelector('input[type="file"]')
    if (!(input instanceof HTMLInputElement)) throw new Error('file input not found')
    const file = new File(['x'], 'clip.png', { type: 'image/png' })
    const inputEvent = firePaste(
      { items: [{ kind: 'file', getAsFile: () => file }] },
      input,
    )
    expect(inputEvent.defaultPrevented).toBe(false)
    expect(mocks.loadImageFile).not.toHaveBeenCalled()

    const textEvent = firePaste({
      items: [{ kind: 'string', getAsFile: () => null }],
    })
    expect(textEvent.defaultPrevented).toBe(false)
    await flushAsyncWork()
    expect(statusText()).toBe('')
    expect(container.textContent).not.toContain('도면 준비')
  })

  test('지원하지 않는 파일만 붙여넣으면 오류 문구를 표시한다', async () => {
    seedProject()
    mountApp()
    await flushAsyncWork()

    const txt = new File(['hi'], 'memo.txt', { type: 'text/plain' })
    const event = firePaste({ items: [{ kind: 'file', getAsFile: () => txt }] })
    expect(event.defaultPrevented).toBe(true)
    await flushAsyncWork()

    expect(statusText()).toContain(UNSUPPORTED_MESSAGE)
    expect(mocks.loadImageFile).not.toHaveBeenCalled()
  })

  test('파일 드래그 중 오버레이를 표시하고 드롭 시 첫 파일로 모달을 연다', async () => {
    seedProject()
    mocks.loadImageFile.mockResolvedValue(makeLoadedImage())
    mountApp()
    await flushAsyncWork()

    const app = container.querySelector('.app')
    if (!(app instanceof HTMLElement)) throw new Error('.app not found')

    fireDrag(app, 'dragenter', { types: ['Files'] })
    expect(container.textContent).toContain(DROP_MESSAGE)

    const overEvent = fireDrag(app, 'dragover', { types: ['Files'] })
    expect(overEvent.defaultPrevented).toBe(true)

    const file = new File(['x'], 'drop.png', { type: 'image/png' })
    fireDrag(app, 'drop', { types: ['Files'], files: [file] })
    await flushAsyncWork()

    expect(container.textContent).not.toContain(DROP_MESSAGE)
    expect(mocks.loadImageFile).toHaveBeenCalledWith(file)
    expect(container.textContent).toContain('도면 준비')
  })

  test('모달이 열려 있는 동안 R/Delete/Backspace는 가구를 바꾸지 않고 Esc는 모달만 닫는다', async () => {
    seedProject()
    mocks.loadImageFile.mockResolvedValue(makeLoadedImage())
    mountApp()
    await flushAsyncWork()

    // 프리셋으로 가구를 추가하면 자동으로 선택된다.
    click(findButton('싱글 침대 100×200cm'))
    await flushAsyncWork()
    expect(container.querySelector('[role="toolbar"]')).not.toBeNull()

    // 뒤쪽 모드를 calibrate로 바꾼 뒤 모달을 연다.
    click(findButton('축척 맞추기'))
    expect(container.querySelector('.calibrate-form')).not.toBeNull()

    uploadFile(new File(['x'], 'plan.png', { type: 'image/png' }))
    await flushAsyncWork()
    expect(container.textContent).toContain('도면 준비')

    pressKey('r')
    pressKey('Delete')
    pressKey('Backspace')
    await flushAsyncWork()

    let saved = savedProject()
    expect(saved.items).toHaveLength(1)
    expect(saved.items[0].rotation).toBe(0)
    expect(container.querySelector('[role="toolbar"]')).not.toBeNull()

    pressKey('Escape')
    await flushAsyncWork()

    expect(container.textContent).not.toContain('도면 준비')
    // 뒤쪽 캔버스의 calibrate 모드는 그대로 유지된다.
    expect(container.querySelector('.calibrate-form')).not.toBeNull()
    saved = savedProject()
    expect(saved.items).toHaveLength(1)
    expect(saved.items[0].rotation).toBe(0)
  })
})
