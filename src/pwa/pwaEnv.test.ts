import { beforeEach, describe, expect, test, vi } from 'vitest'
import {
  IOS_DISMISS_STORAGE_KEY,
  dismissIosInstall,
  isIosInstallDismissed,
  isIosSafari,
  isStandalone,
} from './pwaEnv'

beforeEach(() => localStorage.clear())

describe('isStandalone', () => {
  test('matchMedia display-mode: standalone이면 true', () => {
    const win = {
      matchMedia: (q: string) => ({ matches: q === '(display-mode: standalone)' }) as MediaQueryList,
      navigator: {},
    }
    expect(isStandalone(win)).toBe(true)
  })

  test('iOS navigator.standalone === true이면 true', () => {
    const win = {
      matchMedia: () => ({ matches: false }) as MediaQueryList,
      navigator: { standalone: true },
    }
    expect(isStandalone(win)).toBe(true)
  })

  test('일반 브라우저이면 false', () => {
    const win = {
      matchMedia: () => ({ matches: false }) as MediaQueryList,
      navigator: { standalone: false },
    }
    expect(isStandalone(win)).toBe(false)
  })
})

describe('isIosSafari', () => {
  test('iPhone Safari는 true', () => {
    expect(
      isIosSafari({
        userAgent:
          'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1',
        maxTouchPoints: 5,
      }),
    ).toBe(true)
  })

  test('iPadOS 데스크톱 UA(Macintosh + maxTouchPoints > 1) Safari는 true', () => {
    expect(
      isIosSafari({
        userAgent:
          'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15',
        maxTouchPoints: 5,
      }),
    ).toBe(true)
  })

  test.each([
    [
      'iOS Chrome (CriOS)',
      'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/120.0 Mobile/15E148 Safari/604.1',
      5,
    ],
    [
      'iOS Firefox (FxiOS)',
      'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) FxiOS/120.0 Mobile/15E148 Safari/604.1',
      5,
    ],
    [
      'iOS Edge (EdgiOS)',
      'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) EdgiOS/120.0 Mobile/15E148 Safari/604.1',
      5,
    ],
    [
      'iOS Opera (OPiOS)',
      'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) OPiOS/16.0 Mobile/15E148 Safari/604.1',
      5,
    ],
    [
      'macOS Desktop Safari',
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15',
      0,
    ],
    [
      'Android Chrome',
      'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Mobile Safari/537.36',
      5,
    ],
  ])('%s는 false', (_label, userAgent, maxTouchPoints) => {
    expect(isIosSafari({ userAgent, maxTouchPoints })).toBe(false)
  })
})

describe('iOS 설치 안내 닫기 저장', () => {
  test('초기 상태는 false, 닫기 저장 후 true', () => {
    expect(isIosInstallDismissed()).toBe(false)
    dismissIosInstall()
    expect(localStorage.getItem(IOS_DISMISS_STORAGE_KEY)).toBe('1')
    expect(isIosInstallDismissed()).toBe(true)
  })

  test('localStorage 접근 예외 시 크래시하지 않고 안전하게 false/무시 처리', () => {
    const broken = {
      getItem: vi.fn(() => {
        throw new Error('denied')
      }),
      setItem: vi.fn(() => {
        throw new Error('denied')
      }),
    }
    expect(isIosInstallDismissed(broken)).toBe(false)
    expect(() => dismissIosInstall(broken)).not.toThrow()
  })

  test('window.localStorage getter 자체가 예외를 던져도 크래시하지 않는다', () => {
    const descriptor = Object.getOwnPropertyDescriptor(window, 'localStorage')
    Object.defineProperty(window, 'localStorage', {
      configurable: true,
      get() {
        throw new DOMException('denied', 'SecurityError')
      },
    })
    try {
      expect(() => isIosInstallDismissed()).not.toThrow()
      expect(isIosInstallDismissed()).toBe(false)
      expect(() => dismissIosInstall()).not.toThrow()
    } finally {
      if (descriptor === undefined) {
        Reflect.deleteProperty(window, 'localStorage')
      } else {
        Object.defineProperty(window, 'localStorage', descriptor)
      }
    }
  })
})
