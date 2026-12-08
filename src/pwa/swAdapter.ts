export type SwRegisterCallbacks = { onNeedRefresh: () => void }

export type SwRegisterFn = (
  callbacks: SwRegisterCallbacks,
) => (reloadPage?: boolean) => Promise<void>

// virtual:pwa-register는 정적 import하면 Vitest(jsdom)에서 가상 모듈 해석에 실패한다.
// 서비스 워커가 있는 브라우저에서만 동적 import해 등록 코드를 지연 로드한다.
export const defaultRegisterSw: SwRegisterFn = callbacks => {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
    return async () => undefined
  }

  let updateServiceWorker: ((reloadPage?: boolean) => Promise<void>) | undefined
  const ready = import('virtual:pwa-register')
    .then(({ registerSW }) => {
      updateServiceWorker = registerSW({ onNeedRefresh: callbacks.onNeedRefresh })
    })
    .catch(() => undefined)

  return async reloadPage => {
    await ready
    await updateServiceWorker?.(reloadPage)
  }
}
