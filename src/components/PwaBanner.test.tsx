import type { ReactElement } from 'react'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import type { Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { PwaBanner } from './PwaBanner'
import { TopBar } from './TopBar'
import type { TopBarProps } from './TopBar'

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const IOS_GUIDE =
  '홈 화면에 추가해 앱처럼 쓸 수 있어요: Safari 공유 버튼 → "홈 화면에 추가"'

let container: HTMLDivElement
let root: Root | null = null

function render(element: ReactElement) {
  act(() => {
    root = createRoot(container)
    root.render(element)
  })
}

function findButton(label: string): HTMLButtonElement {
  const button = Array.from(container.querySelectorAll('button')).find(
    candidate => candidate.textContent === label,
  )
  if (!(button instanceof HTMLButtonElement)) throw new Error(`button not found: ${label}`)
  return button
}

function click(element: HTMLElement) {
  act(() => {
    element.click()
  })
}

function topBarProps(overrides: Partial<TopBarProps> = {}): TopBarProps {
  return {
    onFile: vi.fn(),
    onCalibrate: vi.fn(),
    onMeasure: vi.fn(),
    canMeasure: false,
    onCancel: vi.fn(),
    canCancel: false,
    onSave: vi.fn(),
    onExport: vi.fn(),
    status: '',
    magnet: true,
    onMagnetChange: vi.fn(),
    ...overrides,
  }
}

const bannerBase = {
  needRefresh: false,
  showIosGuide: false,
  onApplyUpdate: vi.fn(),
  onDismissUpdate: vi.fn(),
  onDismissIosGuide: vi.fn(),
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

describe('PwaBanner', () => {
  test('업데이트·iOS 안내가 모두 없으면 아무것도 렌더하지 않는다', () => {
    render(<PwaBanner {...bannerBase} />)

    expect(container.innerHTML).toBe('')
  })

  test('업데이트 배너 문구와 새로고침·나중에 버튼이 동작한다', () => {
    const onApplyUpdate = vi.fn()
    const onDismissUpdate = vi.fn()
    render(
      <PwaBanner
        {...bannerBase}
        needRefresh
        onApplyUpdate={onApplyUpdate}
        onDismissUpdate={onDismissUpdate}
      />,
    )

    expect(container.querySelector('[role="status"]')?.textContent).toContain(
      '새 버전이 준비되었습니다.',
    )
    click(findButton('새로고침'))
    click(findButton('나중에'))

    expect(onApplyUpdate).toHaveBeenCalledTimes(1)
    expect(onDismissUpdate).toHaveBeenCalledTimes(1)
  })

  test('iOS 설치 안내 문구와 닫기 버튼이 동작한다', () => {
    const onDismissIosGuide = vi.fn()
    render(
      <PwaBanner
        {...bannerBase}
        showIosGuide
        onDismissIosGuide={onDismissIosGuide}
      />,
    )

    expect(container.querySelector('[role="status"]')?.textContent).toContain(IOS_GUIDE)
    click(findButton('닫기'))

    expect(onDismissIosGuide).toHaveBeenCalledTimes(1)
  })

  test('업데이트와 iOS 안내가 동시에 참이면 업데이트 배너만 표시한다', () => {
    render(<PwaBanner {...bannerBase} needRefresh showIosGuide />)

    expect(container.textContent).toContain('새 버전이 준비되었습니다.')
    expect(container.textContent).not.toContain(IOS_GUIDE)
    expect(container.textContent).not.toContain('닫기')
  })
})

describe('TopBar 설치 버튼', () => {
  test('canInstall이 false이면 앱 설치 버튼이 없다', () => {
    render(<TopBar {...topBarProps()} />)

    expect(container.textContent).not.toContain('앱 설치')
  })

  test('canInstall이 true이면 앱 설치 버튼을 표시하고 클릭 시 onInstall을 호출한다', () => {
    const onInstall = vi.fn()
    render(<TopBar {...topBarProps({ canInstall: true, onInstall })} />)

    click(findButton('앱 설치'))

    expect(onInstall).toHaveBeenCalledTimes(1)
  })
})
