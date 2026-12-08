export const IOS_DISMISS_STORAGE_KEY = 'baechi-haebom:ios-install-dismissed:v1'

// index.html 인라인 스크립트가 React 마운트 전에 잡은 beforeinstallprompt를 1건 보관하는 슬롯.
// 앱 마운트 시 usePwaInstall이 수거하고 비운다.
export const INSTALL_PROMPT_BUFFER_KEY = '__baechiHaebomBeforeInstallPrompt' as const

// Android/데스크톱 Chrome의 설치 프롬프트 이벤트. 표준 DOM 타입에는 아직 없다.
export interface BeforeInstallPromptEvent extends Event {
  readonly platforms?: string[]
  readonly userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>
  prompt(): Promise<void>
}

export type InstallPromptWindow = Window & {
  [INSTALL_PROMPT_BUFFER_KEY]?: BeforeInstallPromptEvent | null
}

type StandaloneWindow = Pick<Window, 'matchMedia'> & {
  navigator?: Navigator | { standalone?: boolean }
}

function defaultWindow(): StandaloneWindow | undefined {
  return typeof window === 'undefined' ? undefined : window
}

function defaultNavigator():
  | Pick<Navigator, 'userAgent' | 'maxTouchPoints'>
  | undefined {
  return typeof navigator === 'undefined' ? undefined : navigator
}

// iOS 홈 화면 앱은 레거시 navigator.standalone, 그 외는 display-mode 미디어 쿼리로 판별한다.
export function isStandalone(win: StandaloneWindow | undefined = defaultWindow()): boolean {
  if (win === undefined) return false
  const mediaStandalone =
    typeof win.matchMedia === 'function' &&
    win.matchMedia('(display-mode: standalone)').matches
  const legacyStandalone =
    win.navigator !== undefined &&
    'standalone' in win.navigator &&
    win.navigator.standalone === true
  return mediaStandalone || legacyStandalone
}

// iPhone/iPad와 iPadOS 데스크톱 UA(Macintosh + 터치)만 iOS로 본다.
// 타사 iOS 브라우저는 설치 안내가 의미 없으므로 Safari만 통과시킨다.
export function isIosSafari(
  nav: Pick<Navigator, 'userAgent' | 'maxTouchPoints'> | undefined = defaultNavigator(),
): boolean {
  if (nav === undefined) return false
  const ua = nav.userAgent
  const iosDevice =
    /iPhone|iPad|iPod/i.test(ua) || (/Macintosh/i.test(ua) && nav.maxTouchPoints > 1)
  if (!iosDevice) return false
  if (!/Safari/i.test(ua)) return false
  return !/CriOS|FxiOS|EdgiOS|OPiOS|Chrome|Android/i.test(ua)
}

// 사생활 보호 모드·샌드박스 iframe에서는 window.localStorage getter 자체가
// SecurityError를 던질 수 있다. 프로퍼티 접근까지 try/catch로 감싼다.
function defaultStorage(): Pick<Storage, 'getItem' | 'setItem'> | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage
  } catch {
    return null
  }
}

// localStorage가 막혀 있어도 앱이 죽지 않게 예외를 흡수한다.
export function isIosInstallDismissed(
  storage: Pick<Storage, 'getItem'> | null = defaultStorage(),
): boolean {
  if (storage === null) return false
  try {
    return storage.getItem(IOS_DISMISS_STORAGE_KEY) === '1'
  } catch {
    return false
  }
}

export function dismissIosInstall(
  storage: Pick<Storage, 'setItem'> | null = defaultStorage(),
): void {
  if (storage === null) return
  try {
    storage.setItem(IOS_DISMISS_STORAGE_KEY, '1')
  } catch {
    // 저장에 실패해도 현재 세션의 메모리 상태로만 숨긴다.
  }
}
