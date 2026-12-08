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
  const mountedRef = useRef(false)

  useEffect(() => {
    mountedRef.current = true
    const updateServiceWorker = register({
      onNeedRefresh: () => {
        if (mountedRef.current) setNeedRefresh(true)
      },
    })
    updateServiceWorkerRef.current = updateServiceWorker
    return () => {
      mountedRef.current = false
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
