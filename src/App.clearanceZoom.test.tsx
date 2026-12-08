import { act } from 'react'
import { createRoot } from 'react-dom/client'
import type { Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import App from './App'
import { STORAGE_KEY } from './storage/projectStore'

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const planMock = vi.hoisted(() => {
  const cameraState = {
    position: { x: -300, y: -200 },
    scale: { x: 1.5, y: 1.5 },
  }
  const captured: {
    position?: { x: number; y: number }
    scale?: { x: number; y: number }
    pixelRatio?: number
  } = {}
  const stage = {
    position: vi.fn((next?: { x: number; y: number }) => {
      if (next !== undefined) cameraState.position = next
      return cameraState.position
    }),
    scale: vi.fn((next?: { x: number; y: number }) => {
      if (next !== undefined) cameraState.scale = next
      return cameraState.scale
    }),
    scaleX: vi.fn(() => cameraState.scale.x),
    scaleY: vi.fn(() => cameraState.scale.y),
    batchDraw: vi.fn(),
    toDataURL: vi.fn((options?: { pixelRatio?: number }) => {
      captured.position = { ...cameraState.position }
      captured.scale = { ...cameraState.scale }
      captured.pixelRatio = options?.pixelRatio
      return 'data:image/png;base64,EXPORT'
    }),
  }
  return { stage, cameraState, captured }
})

vi.mock('./components/PlanCanvas', async () => {
  const React = await import('react')
  return {
    PlanCanvas: (props: {
      stageRef: { current: unknown }
      onViewChange?: (view: number) => void
    }) => {
      const { stageRef, onViewChange } = props
      React.useEffect(() => {
        stageRef.current = planMock.stage
        onViewChange?.(0.5)
      }, [stageRef, onViewChange])
      return React.createElement('div', { className: 'plan-canvas' })
    },
  }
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

function clearanceCheckbox(): HTMLInputElement {
  const label = Array.from(container.querySelectorAll('label.top-bar-magnet')).find(candidate =>
    candidate.textContent?.includes('여유 공간'),
  )
  const input = label?.querySelector('input[type="checkbox"]')
  if (!(input instanceof HTMLInputElement)) throw new Error('clearance checkbox not found')
  return input
}

function click(button: HTMLButtonElement) {
  act(() => {
    button.click()
  })
}

function pressCtrlZ() {
  act(() => {
    window.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'z', ctrlKey: true, bubbles: true, cancelable: true }),
    )
  })
}

beforeEach(() => {
  localStorage.clear()
  container = document.createElement('div')
  document.body.appendChild(container)
  planMock.cameraState.position = { x: -300, y: -200 }
  planMock.cameraState.scale = { x: 1.5, y: 1.5 }
  planMock.captured.position = undefined
  planMock.captured.scale = undefined
  planMock.captured.pixelRatio = undefined
  planMock.stage.position.mockClear()
  planMock.stage.scale.mockClear()
  planMock.stage.scaleX.mockClear()
  planMock.stage.scaleY.mockClear()
  planMock.stage.batchDraw.mockClear()
  planMock.stage.toDataURL.mockClear()
  vi.spyOn(window, 'requestAnimationFrame').mockImplementation(callback => {
    callback(0)
    return 0
  })
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined)
})

afterEach(() => {
  act(() => {
    root?.unmount()
  })
  root = null
  container.remove()
  vi.restoreAllMocks()
})

describe('App 여유 공간·문·줌 통합', () => {
  test('방문을 추가해 반전하고 Ctrl+Z로 복구하며 리마운트 후에도 유지한다', async () => {
    seedProject()
    mountApp()
    await flushAsyncWork()

    click(findButton('방문 열림 80cm'))
    await flushAsyncWork()
    expect(container.textContent).toContain('문 폭 80cm (좌경첩)')

    click(findButton('좌/우 반전'))
    await flushAsyncWork()
    expect(container.textContent).toContain('문 폭 80cm (우경첩)')
    expect(savedProject().items[0]).toMatchObject({ kind: 'door', hinge: 'right', wCm: 80 })

    pressCtrlZ()
    await flushAsyncWork()
    expect(container.textContent).toContain('문 폭 80cm (좌경첩)')
    expect(savedProject().items[0]).toMatchObject({ kind: 'door', hinge: 'left' })

    act(() => {
      root?.unmount()
    })
    root = null
    mountApp()
    await flushAsyncWork()
    expect(savedProject().items[0]).toMatchObject({ kind: 'door', hinge: 'left' })
  })

  test('가구 여유 공간 60cm를 저장하고 여유 공간 체크박스를 토글한다', async () => {
    seedProject()
    mountApp()
    await flushAsyncWork()

    const checkbox = clearanceCheckbox()
    expect(checkbox.checked).toBe(true)

    click(findButton('양문형 냉장고 90×90cm'))
    await flushAsyncWork()
    click(findButton('수정'))
    click(findButton('60cm'))
    click(findButton('적용'))
    await flushAsyncWork()

    expect(container.textContent).toContain('여유 +60cm')
    expect(savedProject().items[0].clearanceCm).toBe(60)

    act(() => {
      checkbox.click()
    })
    expect(clearanceCheckbox().checked).toBe(false)
    act(() => {
      clearanceCheckbox().click()
    })
    expect(clearanceCheckbox().checked).toBe(true)
  })

  test('확대·이동 상태에서 PNG를 내보내면 원본 배율로 캡처한 뒤 화면 상태를 복원한다', async () => {
    seedProject()
    mountApp()
    await flushAsyncWork()

    click(findButton('PNG 내보내기'))
    await flushAsyncWork()

    expect(planMock.stage.toDataURL).toHaveBeenCalledTimes(1)
    expect(planMock.captured.position).toEqual({ x: 0, y: 0 })
    expect(planMock.captured.scale).toEqual({ x: 0.5, y: 0.5 })
    expect(planMock.captured.pixelRatio).toBe(2)
    expect(planMock.cameraState.position).toEqual({ x: -300, y: -200 })
    expect(planMock.cameraState.scale).toEqual({ x: 1.5, y: 1.5 })
    expect(planMock.stage.batchDraw.mock.calls.length).toBeGreaterThanOrEqual(2)
  })
})
