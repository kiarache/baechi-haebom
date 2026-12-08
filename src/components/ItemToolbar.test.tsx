import type { ReactElement } from 'react'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import type { Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import type { Item } from '../model/types'
import { ItemToolbar } from './ItemToolbar'
import type { ItemToolbarProps } from './ItemToolbar'

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

let container: HTMLDivElement
let root: Root | null = null

const item: Item = {
  id: 'item-1',
  name: '책상',
  wCm: 120,
  dCm: 60,
  xCm: 10,
  yCm: 20,
  rotation: 0,
  color: 'purple',
}

function render(element: ReactElement) {
  act(() => {
    root = createRoot(container)
    root.render(element)
  })
}

function props(overrides: Partial<ItemToolbarProps> = {}): ItemToolbarProps {
  return {
    item,
    onRotate: vi.fn(),
    onDuplicate: vi.fn(),
    onDelete: vi.fn(),
    onUpdate: vi.fn(),
    ...overrides,
  }
}

function findButton(label: string, scope: ParentNode = container): HTMLButtonElement {
  const button = Array.from(scope.querySelectorAll('button')).find(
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

function inputByLabel(label: string): HTMLInputElement {
  const input = container.querySelector(`input[aria-label="${label}"]`)
  if (!(input instanceof HTMLInputElement)) throw new Error(`input not found: ${label}`)
  return input
}

function setInput(input: HTMLInputElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set
  act(() => {
    setter?.call(input, value)
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })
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

describe('ItemToolbar 편집', () => {
  test('기본 상태는 수정 폼이 닫혀 있고 삭제 버튼에 전용 클래스가 있다', () => {
    render(<ItemToolbar {...props()} />)

    expect(container.textContent).toContain('점유 120×60cm')
    expect(findButton('수정')).toBeInstanceOf(HTMLButtonElement)
    expect(findButton('회전 90°')).toBeInstanceOf(HTMLButtonElement)
    expect(findButton('복제')).toBeInstanceOf(HTMLButtonElement)
    const deleteButton = findButton('삭제')
    expect(deleteButton.className).toContain('item-toolbar-delete')
    expect(container.querySelector('input[aria-label="가구 이름"]')).toBeNull()
  })

  test('수정을 누르면 현재 값과 색상이 채워진 폼이 열린다', () => {
    render(<ItemToolbar {...props()} />)
    click(findButton('수정'))

    expect(inputByLabel('가구 이름').value).toBe('책상')
    expect(inputByLabel('가구 가로cm').value).toBe('120')
    expect(inputByLabel('가구 세로cm').value).toBe('60')
    const purple = container.querySelector('button[aria-label="보라"]')
    expect(purple?.getAttribute('aria-pressed')).toBe('true')
    const blue = container.querySelector('button[aria-label="파랑"]')
    expect(blue?.getAttribute('aria-pressed')).toBe('false')
  })

  test('이름·치수·색상을 바꿔 적용하면 onUpdate를 호출하고 폼을 닫는다', () => {
    const onUpdate = vi.fn()
    render(<ItemToolbar {...props({ onUpdate })} />)
    click(findButton('수정'))
    setInput(inputByLabel('가구 이름'), '큰 책상')
    setInput(inputByLabel('가구 가로cm'), '140')
    setInput(inputByLabel('가구 세로cm'), '70')
    const blue = container.querySelector('button[aria-label="파랑"]')
    if (!(blue instanceof HTMLButtonElement)) throw new Error('blue swatch not found')
    click(blue)
    click(findButton('적용'))

    expect(onUpdate).toHaveBeenCalledWith({
      name: '큰 책상',
      wCm: 140,
      dCm: 70,
      color: 'blue',
    })
    expect(container.querySelector('input[aria-label="가구 이름"]')).toBeNull()
  })

  test.each(['0', '1001'])(
    '치수가 %s이면 오류를 표시하고 onUpdate를 호출하지 않는다',
    width => {
      const onUpdate = vi.fn()
      render(<ItemToolbar {...props({ onUpdate })} />)
      click(findButton('수정'))
      setInput(inputByLabel('가구 가로cm'), width)
      click(findButton('적용'))

      expect(container.querySelector('[role="alert"]')?.textContent).toBe(
        '1~1000cm 사이로 입력해 주세요.',
      )
      expect(onUpdate).not.toHaveBeenCalled()
      expect(container.querySelector('input[aria-label="가구 이름"]')).not.toBeNull()
    },
  )

  test('취소하면 onUpdate 없이 폼을 닫는다', () => {
    const onUpdate = vi.fn()
    render(<ItemToolbar {...props({ onUpdate })} />)
    click(findButton('수정'))
    setInput(inputByLabel('가구 이름'), '큰 책상')
    click(findButton('취소'))

    expect(onUpdate).not.toHaveBeenCalled()
    expect(container.querySelector('input[aria-label="가구 이름"]')).toBeNull()
  })

  test('여유 공간 60cm 프리셋을 적용하면 clearanceCm을 함께 전달한다', () => {
    const onUpdate = vi.fn()
    render(<ItemToolbar {...props({ onUpdate })} />)
    click(findButton('수정'))
    click(findButton('60cm'))
    click(findButton('적용'))

    expect(onUpdate).toHaveBeenCalledWith({
      name: '책상',
      wCm: 120,
      dCm: 60,
      color: 'purple',
      clearanceCm: 60,
    })
  })

  test('여유 공간이 201이면 오류를 표시하고 onUpdate를 호출하지 않는다', () => {
    const onUpdate = vi.fn()
    render(<ItemToolbar {...props({ onUpdate })} />)
    click(findButton('수정'))
    setInput(inputByLabel('앞쪽 여유cm'), '201')
    click(findButton('적용'))

    expect(container.querySelector('[role="alert"]')?.textContent).toBe(
      '여유 공간은 0~200cm 사이로 입력해 주세요.',
    )
    expect(onUpdate).not.toHaveBeenCalled()
  })

  test('여유 공간이 있는 가구는 상단 행에 여유 치수를 표시한다', () => {
    render(<ItemToolbar {...props({ item: { ...item, clearanceCm: 60 } })} />)
    expect(container.textContent).toContain('여유 +60cm')
  })

  test('문은 문 폭·경첩을 표시하고 반전 버튼과 문 폭 수정 폼을 제공한다', () => {
    const door: Item = {
      ...item,
      name: '방문 열림',
      wCm: 80,
      dCm: 80,
      color: 'gray',
      kind: 'door',
      hinge: 'left',
    }
    const onFlipHinge = vi.fn()
    const onUpdate = vi.fn()
    render(<ItemToolbar {...props({ item: door, onFlipHinge, onUpdate })} />)

    expect(container.textContent).toContain('문 폭 80cm (좌경첩)')
    click(findButton('좌/우 반전'))
    expect(onFlipHinge).toHaveBeenCalledTimes(1)

    click(findButton('수정'))
    expect(inputByLabel('문 폭cm').value).toBe('80')
    expect(container.querySelector('input[aria-label="앞쪽 여유cm"]')).toBeNull()
    setInput(inputByLabel('문 폭cm'), '90')
    click(findButton('적용'))

    expect(onUpdate).toHaveBeenCalledWith(
      expect.objectContaining({ wCm: 90, dCm: 90, name: '방문 열림' }),
    )
  })
})
