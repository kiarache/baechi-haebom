import type { ReactElement } from 'react'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import type { Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { MAX_LAYOUTS } from '../model/layouts'
import type { LayoutVariant } from '../model/types'
import { LayoutBar } from './LayoutBar'
import type { LayoutBarProps } from './LayoutBar'

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

let container: HTMLDivElement
let root: Root | null = null

const twoLayouts: LayoutVariant[] = [
  { id: 'layout-1', name: '배치안 1', items: [] },
  { id: 'layout-2', name: '배치안 2', items: [] },
]

function render(element: ReactElement) {
  act(() => {
    root = createRoot(container)
    root.render(element)
  })
}

function props(overrides: Partial<LayoutBarProps> = {}): LayoutBarProps {
  return {
    layouts: twoLayouts,
    activeLayoutId: 'layout-1',
    onSelect: vi.fn(),
    onAdd: vi.fn(),
    onDuplicate: vi.fn(),
    onRename: vi.fn(),
    onDelete: vi.fn(),
    ...overrides,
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

function tab(name: string): HTMLButtonElement {
  const button = Array.from(container.querySelectorAll('[role="tab"]')).find(
    candidate => candidate.textContent === name,
  )
  if (!(button instanceof HTMLButtonElement)) throw new Error(`tab not found: ${name}`)
  return button
}

function renameInput(): HTMLInputElement {
  const input = container.querySelector('input[aria-label="배치안 이름"]')
  if (!(input instanceof HTMLInputElement)) throw new Error('rename input not found')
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

describe('LayoutBar', () => {
  test('모든 배치안을 탭으로 렌더하고 비활성 탭 클릭 시 onSelect를 호출한다', () => {
    const onSelect = vi.fn()
    render(<LayoutBar {...props({ onSelect })} />)

    expect(container.querySelector('[role="tablist"]')?.getAttribute('aria-label')).toBe(
      '배치안 목록',
    )
    expect(tab('배치안 1').getAttribute('aria-selected')).toBe('true')
    expect(tab('배치안 2').getAttribute('aria-selected')).toBe('false')

    click(tab('배치안 2'))
    expect(onSelect).toHaveBeenCalledWith('layout-2')
  })

  test('배치안이 1개면 삭제가 비활성이고 추가·복제는 활성이다', () => {
    render(<LayoutBar {...props({ layouts: [twoLayouts[0]], activeLayoutId: 'layout-1' })} />)

    expect(findButton('삭제').disabled).toBe(true)
    expect(findButton('+ 추가').disabled).toBe(false)
    expect(findButton('복제').disabled).toBe(false)
  })

  test('배치안이 최대 개수면 추가·복제가 비활성이고 삭제는 활성이다', () => {
    const layouts = Array.from({ length: MAX_LAYOUTS }, (_, index) => ({
      id: `layout-${index + 1}`,
      name: `배치안 ${index + 1}`,
      items: [],
    }))
    render(<LayoutBar {...props({ layouts, activeLayoutId: 'layout-1' })} />)

    expect(findButton('+ 추가').disabled).toBe(true)
    expect(findButton('복제').disabled).toBe(true)
    expect(findButton('삭제').disabled).toBe(false)
  })

  test('이름 변경 폼에서 저장하면 onRename을 호출하고 폼을 닫는다', () => {
    const onRename = vi.fn()
    render(<LayoutBar {...props({ onRename })} />)
    click(findButton('이름 변경'))

    expect(renameInput().value).toBe('배치안 1')
    setInput(renameInput(), '창가 배치')
    click(findButton('저장'))

    expect(onRename).toHaveBeenCalledWith('layout-1', '창가 배치')
    expect(container.querySelector('input[aria-label="배치안 이름"]')).toBeNull()
  })

  test('빈 이름 제출은 무시하고 Escape와 취소로 폼을 닫는다', () => {
    const onRename = vi.fn()
    render(<LayoutBar {...props({ onRename })} />)
    click(findButton('이름 변경'))
    setInput(renameInput(), '   ')
    click(findButton('저장'))
    expect(onRename).not.toHaveBeenCalled()
    expect(container.querySelector('input[aria-label="배치안 이름"]')).not.toBeNull()

    act(() => {
      renameInput().dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    })
    expect(container.querySelector('input[aria-label="배치안 이름"]')).toBeNull()

    click(findButton('이름 변경'))
    click(findButton('취소'))
    expect(container.querySelector('input[aria-label="배치안 이름"]')).toBeNull()
    expect(onRename).not.toHaveBeenCalled()
  })

  test('disabled이면 탭과 액션 버튼이 모두 비활성화된다', () => {
    render(<LayoutBar {...props({ disabled: true })} />)

    expect(tab('배치안 1').disabled).toBe(true)
    expect(tab('배치안 2').disabled).toBe(true)
    expect(findButton('+ 추가').disabled).toBe(true)
    expect(findButton('복제').disabled).toBe(true)
    expect(findButton('이름 변경').disabled).toBe(true)
    expect(findButton('삭제').disabled).toBe(true)
  })

  test('이름 변경 중 다른 탭을 클릭하면 폼을 닫고 전환한다', () => {
    const onSelect = vi.fn()
    render(<LayoutBar {...props({ onSelect })} />)
    click(findButton('이름 변경'))
    expect(container.querySelector('input[aria-label="배치안 이름"]')).not.toBeNull()

    click(tab('배치안 2'))
    expect(onSelect).toHaveBeenCalledWith('layout-2')
    expect(container.querySelector('input[aria-label="배치안 이름"]')).toBeNull()
  })

  test('이름 변경 중 disabled로 전환되면 폼을 숨긴다', () => {
    render(<LayoutBar {...props()} />)
    click(findButton('이름 변경'))
    expect(container.querySelector('input[aria-label="배치안 이름"]')).not.toBeNull()

    act(() => {
      root?.render(<LayoutBar {...props({ disabled: true })} />)
    })
    expect(container.querySelector('input[aria-label="배치안 이름"]')).toBeNull()
  })
})
