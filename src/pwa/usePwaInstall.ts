import { useCallback, useEffect, useRef, useState } from 'react'
import {
  INSTALL_PROMPT_BUFFER_KEY,
  dismissIosInstall,
  isIosInstallDismissed,
  isIosSafari,
  isStandalone,
} from './pwaEnv'
import type { BeforeInstallPromptEvent, InstallPromptWindow } from './pwaEnv'

export type InstallPromptOutcome = 'accepted' | 'dismissed' | 'unavailable'

export type UsePwaInstallOptions = { onInstalled?: () => void }

export type PwaInstallState = {
  canPromptInstall: boolean
  showIosGuide: boolean
  promptInstall: () => Promise<InstallPromptOutcome>
  dismissIosGuide: () => void
}

// index.html 인라인 스크립트가 React 마운트 전에 잡아 둔 프롬프트를 읽는다.
function readBufferedInstallPrompt(): BeforeInstallPromptEvent | null {
  if (typeof window === 'undefined') return null
  return (window as InstallPromptWindow)[INSTALL_PROMPT_BUFFER_KEY] ?? null
}

function clearBufferedInstallPrompt(): void {
  if (typeof window === 'undefined') return
  const win = window as InstallPromptWindow
  win[INSTALL_PROMPT_BUFFER_KEY] = null
}

export function usePwaInstall(options: UsePwaInstallOptions = {}): PwaInstallState {
  const [standalone, setStandalone] = useState(() => isStandalone())
  const [iosSafari] = useState(() => isIosSafari())
  const [iosDismissed, setIosDismissed] = useState(() => isIosInstallDismissed())
  // StrictMode의 초기화 중복 실행에도 슬롯을 지우지 않도록 여기서는 읽기만 하고,
  // 슬롯 정리는 마운트 effect에서 한 번만 한다.
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(
    readBufferedInstallPrompt,
  )
  const deferredPromptRef = useRef<BeforeInstallPromptEvent | null>(deferredPrompt)
  const installedNotifiedRef = useRef(false)
  const onInstalledRef = useRef(options.onInstalled)

  // onInstalled가 매 렌더 새 함수여도 리스너를 다시 등록하지 않도록 ref로 최신 값을 본다.
  useEffect(() => {
    onInstalledRef.current = options.onInstalled
  }, [options.onInstalled])

  const notifyInstalled = useCallback(() => {
    if (installedNotifiedRef.current) return
    installedNotifiedRef.current = true
    onInstalledRef.current?.()
  }, [])

  useEffect(() => {
    // 마운트 전에 버퍼링된 이벤트를 수거·소비한다. 초기 state와 같으면 다시 설정하지 않는다.
    const buffered = readBufferedInstallPrompt()
    clearBufferedInstallPrompt()
    if (!standalone && buffered !== null && buffered !== deferredPromptRef.current) {
      deferredPromptRef.current = buffered
      // oxlint-disable-next-line react-hooks/set-state-in-effect -- index.html이 마운트 전에 버퍼링한 설치 프롬프트를 수거한다.
      setDeferredPrompt(buffered)
    }

    const handleBeforeInstallPrompt = (event: Event) => {
      if (standalone) return
      // 브라우저 기본 미니 배너 대신 앱 상단 바 버튼으로 직접 띄운다.
      event.preventDefault()
      // 인라인 스크립트 슬롯에도 같은 이벤트가 들어 있으므로 훅이 소유권을 가져간다.
      clearBufferedInstallPrompt()
      const promptEvent = event as BeforeInstallPromptEvent
      deferredPromptRef.current = promptEvent
      setDeferredPrompt(promptEvent)
    }
    const handleAppInstalled = () => {
      clearBufferedInstallPrompt()
      deferredPromptRef.current = null
      setDeferredPrompt(null)
      setStandalone(true)
      notifyInstalled()
    }
    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt)
    window.addEventListener('appinstalled', handleAppInstalled)
    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt)
      window.removeEventListener('appinstalled', handleAppInstalled)
    }
  }, [standalone, notifyInstalled])

  const promptInstall = useCallback(async (): Promise<InstallPromptOutcome> => {
    const event = deferredPromptRef.current
    if (event === null) return 'unavailable'
    // 브라우저 규격상 프롬프트는 1회용이다. 호출 즉시 비워 중복 호출을 막는다.
    deferredPromptRef.current = null
    clearBufferedInstallPrompt()
    setDeferredPrompt(null)
    try {
      await event.prompt()
      const { outcome } = await event.userChoice
      if (outcome === 'accepted') {
        setStandalone(true)
        notifyInstalled()
      }
      return outcome
    } catch {
      return 'unavailable'
    }
  }, [notifyInstalled])

  const dismissIosGuide = useCallback(() => {
    // localStorage가 막혀 있어도 메모리 상태로 현재 세션에서는 숨긴다.
    dismissIosInstall()
    setIosDismissed(true)
  }, [])

  return {
    canPromptInstall: !standalone && deferredPrompt !== null,
    showIosGuide: !standalone && iosSafari && !iosDismissed && deferredPrompt === null,
    promptInstall,
    dismissIosGuide,
  }
}
