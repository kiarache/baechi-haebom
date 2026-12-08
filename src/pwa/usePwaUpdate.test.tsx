import { act } from 'react'
import { createRoot } from 'react-dom/client'
import type { Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { usePwaUpdate } from './usePwaUpdate'
import type { SwRegisterCallbacks, SwRegisterFn } from './swAdapter'
import type { PwaUpdateState } from './usePwaUpdate'

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

let container: HTMLDivElement
let root: Root | null = null

function mountHook(register: SwRegisterFn) {
  let latest: PwaUpdateState | null = null
  function Harness() {
    latest = usePwaUpdate(register)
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

function createRegister() {
  const updateServiceWorker = vi.fn(async () => undefined)
  let callbacks: SwRegisterCallbacks | null = null
  const register = vi.fn<SwRegisterFn>(received => {
    callbacks = received
    return updateServiceWorker
  })
  return {
    register,
    updateServiceWorker,
    needRefresh: () => {
      if (callbacks === null) throw new Error('register is not called')
      callbacks.onNeedRefresh()
    },
  }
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

describe('usePwaUpdate', () => {
  test('마운트 시 register를 1회 호출하고 needRefresh는 false다', () => {
    const { register } = createRegister()
    const state = mountHook(register)

    expect(register).toHaveBeenCalledTimes(1)
    expect(state().needRefresh).toBe(false)
  })

  test('onNeedRefresh 콜백이 오면 needRefresh가 true가 된다', () => {
    const { register, needRefresh } = createRegister()
    const state = mountHook(register)

    act(() => {
      needRefresh()
    })

    expect(state().needRefresh).toBe(true)
  })

  test('applyUpdate는 updateServiceWorker(true)를 호출한다', async () => {
    const { register, updateServiceWorker } = createRegister()
    const state = mountHook(register)

    await act(async () => {
      await state().applyUpdate()
    })

    expect(updateServiceWorker).toHaveBeenCalledWith(true)
  })

  test('dismissUpdate는 needRefresh를 false로 되돌린다', () => {
    const { register, needRefresh } = createRegister()
    const state = mountHook(register)

    act(() => {
      needRefresh()
    })
    expect(state().needRefresh).toBe(true)

    act(() => {
      state().dismissUpdate()
    })

    expect(state().needRefresh).toBe(false)
  })
})
