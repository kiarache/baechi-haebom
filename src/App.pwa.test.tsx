import { act } from 'react'
import { createRoot } from 'react-dom/client'
import type { Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import App from './App'
import { readDimensionNumbers } from './floorplan/ocr'
import { STORAGE_KEY } from './storage/projectStore'

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const AUTO_SCALE_OFFLINE =
  '오프라인 상태에서는 자동 축척을 사용할 수 없습니다. 두 점을 직접 찍어 주세요.'
const AUTO_SCALE_FAILED = '자동으로 찾지 못했습니다. 두 점을 직접 찍어 주세요.'
const INSTALL_SUCCESS = '앱을 설치했습니다.'

const swMock = vi.hoisted(() => {
  let callbacks: { onNeedRefresh: () => void } | null = null
  const updateServiceWorker = vi.fn(async () => undefined)
  const defaultRegisterSw = vi.fn((received: { onNeedRefresh: () => void }) => {
    callbacks = received
    return updateServiceWorker
  })
  return {
    defaultRegisterSw,
    updateServiceWorker,
    triggerNeedRefresh: () => callbacks?.onNeedRefresh(),
    reset: () => {
      callbacks = null
      defaultRegisterSw.mockClear()
      updateServiceWorker.mockClear()
    },
  }
})

vi.mock('./pwa/swAdapter', () => ({ defaultRegisterSw: swMock.defaultRegisterSw }))

vi.mock('./floorplan/ocr', () => ({ readDimensionNumbers: vi.fn() }))

vi.mock('./floorplan/loadImage', async importOriginal => {
  const actual = await importOriginal<typeof import('./floorplan/loadImage')>()
  return {
    ...actual,
    dataUrlToGray: vi.fn(async () => ({
      width: 100,
      height: 100,
      data: new Uint8Array(100 * 100),
    })),
    imageFileToDataUrl: vi.fn(),
  }
})

let container: HTMLDivElement
let root: Root | null = null

function seedFloorplan() {
  localStorage.setItem(
    STORAGE_KEY,
    JSON.stringify({
      version: 1,
      floorplan: {
        imageDataUrl: 'data:image/png;base64,AA==',
        widthPx: 100,
        heightPx: 100,
        pxPerCm: null,
        calibration: null,
      },
      items: [],
    }),
  )
}

function mountApp() {
  act(() => {
    root = createRoot(container)
    root.render(<App />)
  })
}

function findButton(label: string): HTMLButtonElement {
  const button = Array.from(container.querySelectorAll('button')).find(
    candidate => candidate.textContent === label,
  )
  if (!(button instanceof HTMLButtonElement)) throw new Error(`button not found: ${label}`)
  return button
}

function statusText(): string {
  return container.querySelector('.top-bar-status')?.textContent ?? ''
}

function click(label: string) {
  act(() => {
    findButton(label).click()
  })
}

function setOnline(online: boolean) {
  Object.defineProperty(window.navigator, 'onLine', {
    configurable: true,
    value: online,
  })
}

async function flushAsyncWork() {
  // 이벤트 핸들러가 반환한 Promise 체인(OCR → setStatus/finally)이 끝날 때까지 기다린다.
  await act(async () => {
    await new Promise(resolve => setTimeout(resolve, 0))
    await Promise.resolve()
  })
}

function fireBeforeInstallPrompt(outcome: 'accepted' | 'dismissed') {
  const prompt = vi.fn(async () => undefined)
  const event = new Event('beforeinstallprompt', { cancelable: true })
  Object.defineProperty(event, 'prompt', { value: prompt })
  Object.defineProperty(event, 'userChoice', {
    value: Promise.resolve({ outcome, platform: 'web' }),
  })
  act(() => {
    window.dispatchEvent(event)
  })
  return { event, prompt }
}

beforeEach(() => {
  localStorage.clear()
  swMock.reset()
  vi.mocked(readDimensionNumbers).mockReset()
  setOnline(true)
  container = document.createElement('div')
  document.body.appendChild(container)
})

afterEach(() => {
  act(() => {
    root?.unmount()
  })
  root = null
  container.remove()
  setOnline(true)
  vi.restoreAllMocks()
})

describe('App PWA 통합', () => {
  test('오프라인이면 OCR을 호출하지 않고 자동 축척을 막는다', async () => {
    seedFloorplan()
    mountApp()
    click('축척 맞추기')
    setOnline(false)

    click('자동 축척')
    await flushAsyncWork()

    expect(readDimensionNumbers).not.toHaveBeenCalled()
    expect(statusText()).toContain(AUTO_SCALE_OFFLINE)
    expect(findButton('자동 축척').disabled).toBe(false)
  })

  test('실행 중 오프라인이 되면 오프라인 문구를, 온라인이면 일반 실패 문구를 표시한다', async () => {
    seedFloorplan()
    mountApp()
    click('축척 맞추기')
    setOnline(true)
    vi.mocked(readDimensionNumbers).mockImplementation(async () => {
      setOnline(false)
      throw new Error('offline')
    })

    click('자동 축척')
    await flushAsyncWork()

    expect(statusText()).toContain(AUTO_SCALE_OFFLINE)
    expect(findButton('자동 축척').disabled).toBe(false)

    setOnline(true)
    vi.mocked(readDimensionNumbers).mockImplementation(async () => {
      throw new Error('online failure')
    })

    click('자동 축척')
    await flushAsyncWork()

    expect(statusText()).toContain(AUTO_SCALE_FAILED)
    expect(findButton('자동 축척').disabled).toBe(false)
  })

  test('설치 수락 후 앱 설치 버튼이 사라지고 설치 완료 문구가 표시된다', async () => {
    mountApp()
    fireBeforeInstallPrompt('accepted')
    expect(findButton('앱 설치')).toBeInstanceOf(HTMLButtonElement)

    act(() => {
      findButton('앱 설치').click()
    })
    await flushAsyncWork()

    expect(container.textContent).not.toContain('앱 설치')
    expect(statusText()).toContain(INSTALL_SUCCESS)
  })

  test('업데이트 알림이 오면 배너가 뜨고 새로고침이 SW 갱신을 호출한다', async () => {
    mountApp()

    act(() => {
      swMock.triggerNeedRefresh()
    })

    expect(container.textContent).toContain('새 버전이 준비되었습니다.')

    act(() => {
      findButton('새로고침').click()
    })
    await flushAsyncWork()

    expect(swMock.updateServiceWorker).toHaveBeenCalledWith(true)
  })
})
