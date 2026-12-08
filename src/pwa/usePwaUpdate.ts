import { useCallback, useEffect, useRef, useState } from 'react'
import { defaultRegisterSw } from './swAdapter'
import type { SwRegisterFn } from './swAdapter'

export type PwaUpdateState = {
  needRefresh: boolean
  applyUpdate: () => Promise<void>
  dismissUpdate: () => void
}

export function usePwaUpdate(register: SwRegisterFn = defaultRegisterSw): PwaUpdateState {
  const [needRefresh, setNeedRefresh] = useState(false)
  const updateServiceWorkerRef = useRef<(reloadPage?: boolean) => Promise<void>>(
    async () => undefined,
  )

  useEffect(() => {
    // 이 effect 실행에만 유효한 플래그다. 다른 effect 인스턴스와 공유하지 않는다.
    let active = true
    const updateServiceWorker = register({
      onNeedRefresh: () => {
        if (active) setNeedRefresh(true)
      },
    })
    updateServiceWorkerRef.current = updateServiceWorker
    return () => {
      active = false
    }
  }, [register])

  const applyUpdate = useCallback(
    () => updateServiceWorkerRef.current(true),
    [],
  )

  const dismissUpdate = useCallback(() => {
    setNeedRefresh(false)
  }, [])

  return { needRefresh, applyUpdate, dismissUpdate }
}
