import { expect, test } from 'vitest'
test('jsdom 환경', () => { expect(typeof window.localStorage).toBe('object') })
