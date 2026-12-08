import { act } from 'react'
import { createRoot } from 'react-dom/client'
import type { Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { INSTALL_PROMPT_BUFFER_KEY, IOS_DISMISS_STORAGE_KEY } from './pwaEnv'
import type { BeforeInstallPromptEvent, InstallPromptWindow } from './pwaEnv'
import { usePwaInstall } from './usePwaInstall'
import type { PwaInstallState, UsePwaInstallOptions } from './usePwaInstall'

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const IPHONE_SAFARI_UA =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1'

const originalUserAgentDescriptor = Object.getOwnPropertyDescriptor(
  window.navigator,
  'userAgent',
)
const originalMaxTouchPointsDescriptor = Object.getOwnPropertyDescriptor(
  window.navigator,
  'maxTouchPoints',
)

let container: HTMLDivElement
let root: Root | null = null

function bufferWindow(): InstallPromptWindow {
  return window as InstallPromptWindow
}

function setUserAgent(userAgent: string, maxTouchPoints: number) {
  Object.defineProperty(window.navigator, 'userAgent', {
    configurable: true,
    value: userAgent,
  })
  Object.defineProperty(window.navigator, 'maxTouchPoints', {
    configurable: true,
    value: maxTouchPoints,
  })
}

function restoreProperty(
  target: object,
  key: string,
  descriptor: PropertyDescriptor | undefined,
) {
  if (descriptor === undefined) {
    Reflect.deleteProperty(target, key)
    return
  }
  Object.defineProperty(target, key, descriptor)
}

function setStandaloneMode(matches: boolean) {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: query === '(display-mode: standalone)' ? matches : false,
    media: query,
    onchange: null,
    addListener: () => undefined,
    removeListener: () => undefined,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    dispatchEvent: () => false,
  }))
}

function mountHook(options?: UsePwaInstallOptions) {
  let latest: PwaInstallState | null = null
  function Harness() {
    latest = usePwaInstall(options)
    return null
  }
  act(() => {
    root = createRoot(container)
    root.render(<Harness />)
  })
  return () => {
    if (latest === null) throw new Error('hook is not mounted')
    return latest
  }
}

function fireBeforeInstallPrompt(outcome: 'accepted' | 'dismissed') {
  const prompt = vi.fn(async () => undefined)
  const event = new Event('beforeinstallprompt', { cancelable: true }) as BeforeInstallPromptEvent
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
  bufferWindow()[INSTALL_PROMPT_BUFFER_KEY] = null
  container = document.createElement('div')
  document.body.appendChild(container)
})

afterEach(() => {
  act(() => {
    root?.unmount()
  })
  root = null
  container.remove()
  bufferWindow()[INSTALL_PROMPT_BUFFER_KEY] = null
  restoreProperty(window.navigator, 'userAgent', originalUserAgentDescriptor)
  restoreProperty(window.navigator, 'maxTouchPoints', originalMaxTouchPointsDescriptor)
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('usePwaInstall', () => {
  test('마운트 전에 버퍼링된 beforeinstallprompt를 수거하고 슬롯을 비운다', async () => {
    const prompt = vi.fn(async () => undefined)
    const event = new Event('beforeinstallprompt', {
      cancelable: true,
    }) as BeforeInstallPromptEvent
    Object.defineProperty(event, 'prompt', { value: prompt })
    Object.defineProperty(event, 'userChoice', {
      value: Promise.resolve({ outcome: 'accepted', platform: 'web' }),
    })
    bufferWindow()[INSTALL_PROMPT_BUFFER_KEY] = event

    const state = mountHook()

    expect(state().canPromptInstall).toBe(true)
    expect(bufferWindow()[INSTALL_PROMPT_BUFFER_KEY]).toBeNull()

    let result = ''
    await act(async () => {
      result = await state().promptInstall()
    })

    expect(result).toBe('accepted')
    expect(prompt).toHaveBeenCalledTimes(1)
  })

  test('beforeinstallprompt 수신 시 preventDefault하고 설치 버튼 상태가 된다', () => {
    const state = mountHook()
    expect(state().canPromptInstall).toBe(false)

    const { event } = fireBeforeInstallPrompt('accepted')

    expect(event.defaultPrevented).toBe(true)
    expect(state().canPromptInstall).toBe(true)
    expect(state().showIosGuide).toBe(false)
  })

  test('수락 시 버튼이 사라지고 onInstalled가 appinstalled와 중복 호출되지 않는다', async () => {
    const onInstalled = vi.fn()
    const state = mountHook({ onInstalled })
    const { prompt } = fireBeforeInstallPrompt('accepted')

    let result = ''
    await act(async () => {
      result = await state().promptInstall()
    })

    expect(prompt).toHaveBeenCalledTimes(1)
    expect(result).toBe('accepted')
    expect(state().canPromptInstall).toBe(false)
    expect(onInstalled).toHaveBeenCalledTimes(1)

    act(() => {
      window.dispatchEvent(new Event('appinstalled'))
    })

    expect(state().canPromptInstall).toBe(false)
    expect(onInstalled).toHaveBeenCalledTimes(1)
  })

  test('거절 시 버튼을 즉시 숨기고 재호출은 예외 없이 unavailable을 반환한다', async () => {
    const onInstalled = vi.fn()
    const state = mountHook({ onInstalled })
    const { prompt } = fireBeforeInstallPrompt('dismissed')

    let result = ''
    await act(async () => {
      result = await state().promptInstall()
    })

    expect(result).toBe('dismissed')
    expect(state().canPromptInstall).toBe(false)
    expect(onInstalled).not.toHaveBeenCalled()

    let secondResult = ''
    await act(async () => {
      secondResult = await state().promptInstall()
    })

    expect(secondResult).toBe('unavailable')
    expect(prompt).toHaveBeenCalledTimes(1)
  })

  test('appinstalled 단독 수신 시 onInstalled가 1회 호출된다', () => {
    const onInstalled = vi.fn()
    const state = mountHook({ onInstalled })

    act(() => {
      window.dispatchEvent(new Event('appinstalled'))
    })

    expect(state().canPromptInstall).toBe(false)
    expect(onInstalled).toHaveBeenCalledTimes(1)
  })

  test('iOS Safari 가이드가 표시되고 닫으면 저장 후 숨긴다', () => {
    setUserAgent(IPHONE_SAFARI_UA, 5)
    const state = mountHook()

    expect(state().showIosGuide).toBe(true)

    act(() => {
      state().dismissIosGuide()
    })

    expect(state().showIosGuide).toBe(false)
    expect(localStorage.getItem(IOS_DISMISS_STORAGE_KEY)).toBe('1')
  })

  test('localStorage 쓰기가 실패해도 iOS 가이드는 현재 세션에서 숨겨진다', () => {
    setUserAgent(IPHONE_SAFARI_UA, 5)
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('denied')
    })
    const state = mountHook()

    expect(state().showIosGuide).toBe(true)

    act(() => {
      state().dismissIosGuide()
    })

    expect(state().showIosGuide).toBe(false)
  })

  test('standalone 모드에서는 설치 버튼과 iOS 가이드가 모두 숨겨진다', () => {
    setStandaloneMode(true)
    setUserAgent(IPHONE_SAFARI_UA, 5)
    const state = mountHook()

    fireBeforeInstallPrompt('accepted')

    expect(state().canPromptInstall).toBe(false)
    expect(state().showIosGuide).toBe(false)
  })
})
