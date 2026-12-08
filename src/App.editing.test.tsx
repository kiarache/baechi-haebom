import { act } from 'react'
import { createRoot } from 'react-dom/client'
import type { Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import App from './App'
import { STORAGE_KEY } from './storage/projectStore'

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const mocks = vi.hoisted(() => ({
  loadImageFile: vi.fn(),
}))

vi.mock('./floorplan/loadImage', async importOriginal => {
  const actual = await importOriginal<typeof import('./floorplan/loadImage')>()
  return { ...actual, loadImageFile: mocks.loadImageFile }
})

vi.mock('./floorplan/ocr', () => ({ readDimensionNumbers: vi.fn() }))

let container: HTMLDivElement
let root: Root | null = null

function seedProject() {
  localStorage.setItem(
    STORAGE_KEY,
    JSON.stringify({
      version: 1,
      floorplan: {
        imageDataUrl: 'data:image/png;base64,SEED',
        widthPx: 1000,
        heightPx: 800,
        pxPerCm: 2,
        calibration: null,
      },
      items: [],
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

function remountApp() {
  act(() => {
    root?.unmount()
  })
  root = null
  mountApp()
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

function findTab(name: string): HTMLButtonElement {
  const tab = Array.from(container.querySelectorAll('[role="tab"]')).find(
    candidate => candidate.textContent === name,
  )
  if (!(tab instanceof HTMLButtonElement)) throw new Error(`tab not found: ${name}`)
  return tab
}

function inputByLabel(label: string): HTMLInputElement {
  const input = container.querySelector(`input[aria-label="${label}"]`)
  if (!(input instanceof HTMLInputElement)) throw new Error(`input not found: ${label}`)
  return input
}

function click(button: HTMLButtonElement) {
  act(() => {
    button.click()
  })
}

function setInput(input: HTMLInputElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set
  act(() => {
    setter?.call(input, value)
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })
}

function pressKey(
  key: string,
  options: { ctrlKey?: boolean; metaKey?: boolean; shiftKey?: boolean } = {},
  target: EventTarget = window,
) {
  act(() => {
    target.dispatchEvent(
      new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...options }),
    )
  })
}

function uploadFile(file: File) {
  const input = container.querySelector('input[type="file"]')
  if (!(input instanceof HTMLInputElement)) throw new Error('file input not found')
  Object.defineProperty(input, 'files', { configurable: true, value: [file] })
  act(() => {
    input.dispatchEvent(new Event('change', { bubbles: true }))
  })
}

async function editName(name: string) {
  click(findButton('수정'))
  setInput(inputByLabel('가구 이름'), name)
  click(findButton('적용'))
  await flushAsyncWork()
}

beforeEach(() => {
  localStorage.clear()
  container = document.createElement('div')
  document.body.appendChild(container)
  mocks.loadImageFile.mockReset()
})

afterEach(() => {
  act(() => {
    root?.unmount()
  })
  root = null
  container.remove()
  vi.restoreAllMocks()
})

describe('App 편집 완성도 통합', () => {
  test('가구를 수정하고 Ctrl+Z·Ctrl+Shift+Z·상단 버튼으로 되돌리고 재실행한다', async () => {
    seedProject()
    mountApp()
    await flushAsyncWork()

    click(findButton('책상 120×60cm'))
    await flushAsyncWork()
    click(findButton('수정'))
    setInput(inputByLabel('가구 이름'), '작업 책상')
    setInput(inputByLabel('가구 가로cm'), '140')
    setInput(inputByLabel('가구 세로cm'), '70')
    const blue = container.querySelector('button[aria-label="파랑"]')
    if (!(blue instanceof HTMLButtonElement)) throw new Error('blue swatch not found')
    click(blue)
    click(findButton('적용'))
    await flushAsyncWork()

    let item = savedProject().items[0]
    expect(item).toMatchObject({ name: '작업 책상', wCm: 140, dCm: 70, color: 'blue' })

    pressKey('z', { ctrlKey: true })
    await flushAsyncWork()
    item = savedProject().items[0]
    expect(item).toMatchObject({ name: '책상', wCm: 120, dCm: 60 })
    expect(item.color).toBeUndefined()

    pressKey('z', { ctrlKey: true, shiftKey: true })
    await flushAsyncWork()
    expect(savedProject().items[0]).toMatchObject({ name: '작업 책상', color: 'blue' })

    pressKey('z', { ctrlKey: true })
    await flushAsyncWork()
    expect(savedProject().items[0].name).toBe('책상')

    click(findButton('다시 실행'))
    await flushAsyncWork()
    expect(savedProject().items[0].name).toBe('작업 책상')

    click(findButton('실행 취소'))
    await flushAsyncWork()
    expect(savedProject().items[0].name).toBe('책상')
  })

  test('배치안 추가·전환·복제·이름 변경·삭제와 리마운트 영속성이 동작한다', async () => {
    seedProject()
    mountApp()
    await flushAsyncWork()

    click(findButton('책상 120×60cm'))
    await flushAsyncWork()
    click(findButton('+ 추가'))
    await flushAsyncWork()

    let saved = savedProject()
    expect(saved.layouts).toHaveLength(2)
    expect(saved.activeLayoutId).toBe(saved.layouts[1].id)
    expect(saved.items).toEqual([])
    expect(findTab('배치안 2').getAttribute('aria-selected')).toBe('true')

    click(findTab('배치안 1'))
    await flushAsyncWork()
    saved = savedProject()
    expect(saved.activeLayoutId).toBe(saved.layouts[0].id)
    expect(saved.items).toHaveLength(1)

    click(findButton('복제'))
    await flushAsyncWork()
    saved = savedProject()
    expect(saved.layouts).toHaveLength(3)
    expect(saved.layouts[2].name).toBe('배치안 1 복사')
    expect(saved.items).toHaveLength(1)
    expect(saved.items[0].id).not.toBe(saved.layouts[0].items[0].id)

    remountApp()
    await flushAsyncWork()
    expect(findTab('배치안 1 복사').getAttribute('aria-selected')).toBe('true')

    click(findButton('이름 변경'))
    setInput(inputByLabel('배치안 이름'), '창가 배치')
    const saveRename = container.querySelector('.layout-rename-form button[type="submit"]')
    if (!(saveRename instanceof HTMLButtonElement)) throw new Error('rename save not found')
    click(saveRename)
    await flushAsyncWork()
    expect(findTab('창가 배치').getAttribute('aria-selected')).toBe('true')
    expect(savedProject().layouts[2].name).toBe('창가 배치')

    click(findButton('삭제'))
    await flushAsyncWork()
    expect(savedProject().layouts).toHaveLength(2)

    pressKey('z', { ctrlKey: true })
    await flushAsyncWork()
    const restored = savedProject()
    expect(restored.layouts).toHaveLength(3)
    expect(restored.activeLayoutId).toBe(restored.layouts[2].id)
    expect(restored.layouts[2].name).toBe('창가 배치')
  })

  test('입력 포커스·축척 모드·준비 모달 중에는 Ctrl+Z가 가구를 되돌리지 않는다', async () => {
    seedProject()
    mountApp()
    await flushAsyncWork()

    click(findButton('책상 120×60cm'))
    await flushAsyncWork()
    await editName('작업 책상')
    expect(savedProject().items[0].name).toBe('작업 책상')

    const nameInput = container.querySelector('.furniture-field input[type="text"]')
    if (!(nameInput instanceof HTMLInputElement)) throw new Error('furniture name input not found')
    act(() => {
      nameInput.focus()
    })
    pressKey('z', { ctrlKey: true }, nameInput)
    await flushAsyncWork()
    expect(savedProject().items[0].name).toBe('작업 책상')

    pressKey('z', { ctrlKey: true })
    await flushAsyncWork()
    expect(savedProject().items[0].name).toBe('책상')

    await editName('작업 책상')
    click(findButton('축척 맞추기'))
    pressKey('z', { ctrlKey: true })
    await flushAsyncWork()
    expect(savedProject().items[0].name).toBe('작업 책상')

    mocks.loadImageFile.mockResolvedValue({
      source: {} as HTMLImageElement,
      widthPx: 1600,
      heightPx: 900,
      cleanup: vi.fn(),
    })
    uploadFile(new File(['x'], 'plan.png', { type: 'image/png' }))
    await flushAsyncWork()
    expect(container.textContent).toContain('도면 준비')

    pressKey('z', { ctrlKey: true })
    await flushAsyncWork()
    expect(savedProject().items[0].name).toBe('작업 책상')
  })
})
