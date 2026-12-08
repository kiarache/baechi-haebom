import type { ReactNode, RefObject } from 'react'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import type { Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import type Konva from 'konva'
import { createDoorItem, createItem } from '../model/items'
import type { Item, Point } from '../model/types'
import { initialState } from '../state/projectReducer'
import type { State } from '../state/projectReducer'
import { PlanCanvas } from './PlanCanvas'
import type { PlanCanvasProps } from './PlanCanvas'

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const konva = vi.hoisted(() => ({
  stage: null as Record<string, unknown> | null,
  rects: [] as Array<Record<string, unknown>>,
  lines: [] as Array<Record<string, unknown>>,
  texts: [] as Array<Record<string, unknown>>,
  circles: [] as Array<Record<string, unknown>>,
  wedges: [] as Array<Record<string, unknown>>,
  images: [] as Array<Record<string, unknown>>,
}))

vi.mock('react-konva', async () => {
  const React = await import('react')
  const record =
    (bucket: Array<Record<string, unknown>>) =>
    (props: Record<string, unknown>) => {
      bucket.push(props)
      return React.createElement(React.Fragment, null, props.children as ReactNode)
    }
  const Stage = (props: Record<string, unknown>) => {
    konva.stage = props
    konva.rects.length = 0
    konva.lines.length = 0
    konva.texts.length = 0
    konva.circles.length = 0
    konva.wedges.length = 0
    konva.images.length = 0
    return React.createElement(React.Fragment, null, props.children as ReactNode)
  }
  return {
    Stage,
    Layer: (props: { children?: ReactNode }) => React.createElement(React.Fragment, null, props.children),
    Group: (props: { children?: ReactNode }) => React.createElement(React.Fragment, null, props.children),
    Rect: record(konva.rects),
    Line: record(konva.lines),
    Text: record(konva.texts),
    Circle: record(konva.circles),
    Wedge: record(konva.wedges),
    Image: record(konva.images),
  }
})

let container: HTMLDivElement
let root: Root | null = null
let widthDescriptor: PropertyDescriptor | undefined
let heightDescriptor: PropertyDescriptor | undefined

function floorplanState(items: Item[] = [], imageDataUrl = 'data:image/png;base64,A'): State {
  return {
    ...initialState,
    project: {
      version: 1,
      floorplan: {
        imageDataUrl,
        widthPx: 1600,
        heightPx: 1200,
        pxPerCm: 2,
        calibration: null,
      },
      items,
    },
  }
}

function fakeStage(): Konva.Stage {
  return {
    getPointerPosition: () => ({ x: 200, y: 150 }),
    getContainer: () => document.createElement('div'),
  } as unknown as Konva.Stage
}

function stageProps(): Record<string, unknown> {
  if (konva.stage === null) throw new Error('stage not rendered')
  return konva.stage
}

function zoomButton(label: string): HTMLButtonElement {
  const button = container.querySelector(`.zoom-controls button[aria-label="${label}"]`)
  if (!(button instanceof HTMLButtonElement)) throw new Error(`zoom button not found: ${label}`)
  return button
}

function click(button: HTMLButtonElement) {
  act(() => {
    button.click()
  })
}

function canvasProps(
  state: State,
  overrides: Partial<PlanCanvasProps> = {},
): PlanCanvasProps {
  return {
    state,
    dispatch: vi.fn(),
    mode: 'edit',
    segment: { a: null, b: null },
    magnet: true,
    onSegmentChange: vi.fn(),
    stageRef: { current: fakeStage() } as RefObject<Konva.Stage | null>,
    ...overrides,
  }
}

function renderCanvas(props: PlanCanvasProps) {
  act(() => {
    root = createRoot(container)
    root.render(<PlanCanvas {...props} />)
  })
}

function rerenderCanvas(props: PlanCanvasProps) {
  act(() => {
    root?.render(<PlanCanvas {...props} />)
  })
}

beforeEach(() => {
  widthDescriptor = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'clientWidth')
  heightDescriptor = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'clientHeight')
  Object.defineProperty(HTMLElement.prototype, 'clientWidth', {
    configurable: true,
    get: () => 800,
  })
  Object.defineProperty(HTMLElement.prototype, 'clientHeight', {
    configurable: true,
    get: () => 600,
  })
  container = document.createElement('div')
  document.body.appendChild(container)
  konva.stage = null
  konva.rects.length = 0
  konva.lines.length = 0
  konva.texts.length = 0
  konva.circles.length = 0
  konva.wedges.length = 0
  konva.images.length = 0
})

afterEach(() => {
  act(() => {
    root?.unmount()
  })
  root = null
  container.remove()
  if (widthDescriptor === undefined) delete (HTMLElement.prototype as { clientWidth?: number }).clientWidth
  else Object.defineProperty(HTMLElement.prototype, 'clientWidth', widthDescriptor)
  if (heightDescriptor === undefined)
    delete (HTMLElement.prototype as { clientHeight?: number }).clientHeight
  else Object.defineProperty(HTMLElement.prototype, 'clientHeight', heightDescriptor)
  vi.restoreAllMocks()
})

describe('PlanCanvas 줌/팬', () => {
  test('뷰포트에 맞춰 100%로 시작하고 1600×1200 도면을 800×600으로 표시한다', () => {
    renderCanvas(canvasProps(floorplanState()))

    const stage = stageProps()
    expect(stage.width).toBe(800)
    expect(stage.height).toBe(600)
    expect(stage.scaleX).toBeCloseTo(0.5, 6)
    expect(stage.scaleY).toBeCloseTo(0.5, 6)
    expect(stage.x).toBe(0)
    expect(stage.y).toBe(0)
    expect(container.textContent).toContain('100%')
    expect(zoomButton('축소').disabled).toBe(true)
    expect(zoomButton('배율 초기화').disabled).toBe(true)
    expect(zoomButton('확대').disabled).toBe(false)
  })

  test('확대·축소 버튼은 125% 단계로 500%까지 오가고 초기화는 100%로 돌린다', () => {
    renderCanvas(canvasProps(floorplanState()))

    click(zoomButton('확대'))
    expect(container.textContent).toContain('125%')
    expect(stageProps().scaleX).toBeCloseTo(0.625, 6)
    expect(zoomButton('축소').disabled).toBe(false)
    expect(zoomButton('배율 초기화').disabled).toBe(false)

    for (let index = 0; index < 20; index += 1) click(zoomButton('확대'))
    expect(container.textContent).toContain('500%')
    expect(zoomButton('확대').disabled).toBe(true)

    click(zoomButton('배율 초기화'))
    expect(container.textContent).toContain('100%')
    expect(stageProps().x).toBe(0)
    expect(stageProps().y).toBe(0)
    expect(zoomButton('축소').disabled).toBe(true)
  })

  test('휠 줌은 기본 동작을 막고 포인터 중심으로 배율을 바꾸며 중심 좌표를 보고한다', () => {
    const centers: Point[] = []
    renderCanvas(
      canvasProps(floorplanState(), {
        onViewportCenterChange: center => centers.push(center),
      }),
    )
    const initialCenter = centers.at(-1)

    const preventDefault = vi.fn()
    act(() => {
      const onWheel = stageProps().onWheel as (event: unknown) => void
      onWheel({ evt: { preventDefault, deltaY: -100 } })
    })

    expect(preventDefault).toHaveBeenCalledTimes(1)
    expect(container.textContent).toContain('115%')
    expect(centers.at(-1)).not.toEqual(initialCenter)
  })

  test('새 평면도가 들어오면 배율이 100%로 리셋된다', () => {
    const first = canvasProps(floorplanState())
    renderCanvas(first)
    click(zoomButton('확대'))
    expect(container.textContent).toContain('125%')

    rerenderCanvas({
      ...first,
      state: floorplanState([], 'data:image/png;base64,B'),
    })
    expect(container.textContent).toContain('100%')
    expect(stageProps().scaleX).toBeCloseTo(0.5, 6)
  })
})

describe('PlanCanvas 여유 공간과 문', () => {
  const furniture: Item = {
    ...createItem({ name: '냉장고', wCm: 90, dCm: 90 }, { xCm: 100, yCm: 100 }),
    id: 'furniture-1',
    clearanceCm: 60,
  }
  const door = createDoorItem({ name: '방문 열림', wCm: 80 }, { xCm: 300, yCm: 100 })

  test('여유 공간이 있는 가구는 점선 영역과 +60cm 라벨을 그리고 문은 부채꼴을 그린다', () => {
    renderCanvas(canvasProps(floorplanState([furniture, door]), { showClearance: true }))

    const clearanceRect = konva.rects.find(rect => Array.isArray(rect.dash))
    expect(clearanceRect).toBeDefined()
    expect(clearanceRect?.dash).toEqual([6, 4])
    expect(konva.texts.some(text => text.text === '+60cm')).toBe(true)
    expect(konva.wedges).toHaveLength(1)
  })

  test('여유 공간 토글을 끄면 여유 영역만 숨기고 문은 계속 표시한다', () => {
    const props = canvasProps(floorplanState([furniture, door]), { showClearance: true })
    renderCanvas(props)
    expect(konva.texts.some(text => text.text === '+60cm')).toBe(true)

    rerenderCanvas({ ...props, showClearance: false })
    expect(konva.rects.some(rect => Array.isArray(rect.dash))).toBe(false)
    expect(konva.texts.some(text => text.text === '+60cm')).toBe(false)
    expect(konva.wedges).toHaveLength(1)
  })
})
