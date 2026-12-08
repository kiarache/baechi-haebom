import { useCallback, useEffect, useRef, useState } from 'react'
import {
  dismissIosInstall,
  isIosInstallDismissed,
  isIosSafari,
  isStandalone,
} from './pwaEnv'
import type { BeforeInstallPromptEvent } from './pwaEnv'

export type InstallPromptOutcome = 'accepted' | 'dismissed' | 'unavailable'

export type UsePwaInstallOptions = { onInstalled?: () => void }

export type PwaInstallState = {
  canPromptInstall: boolean
  showIosGuide: boolean
  promptInstall: () => Promise<InstallPromptOutcome>
  dismissIosGuide: () => void
}

export function usePwaInstall(options: UsePwaInstallOptions = {}): PwaInstallState {
  const [standalone, setStandalone] = useState(() => isStandalone())
  const [iosSafari] = useState(() => isIosSafari())
  const [iosDismissed, setIosDismissed] = useState(() => isIosInstallDismissed())
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null)
  const deferredPromptRef = useRef<BeforeInstallPromptEvent | null>(null)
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
    const handleBeforeInstallPrompt = (event: Event) => {
      if (standalone) return
      // 브라우저 기본 미니 배너 대신 앱 상단 바 버튼으로 직접 띄운다.
      event.preventDefault()
      const promptEvent = event as BeforeInstallPromptEvent
      deferredPromptRef.current = promptEvent
      setDeferredPrompt(promptEvent)
    }
    const handleAppInstalled = () => {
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
