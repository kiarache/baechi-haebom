import { expect, test } from 'vitest'
import { cmToPx, computePxPerCm, pxToCm } from './scale'

test('수평 330px 선분이 330cm면 1px/cm', () => {
  expect(computePxPerCm({ x: 0, y: 0 }, { x: 330, y: 0 }, 330)).toBe(1)
})
test('대각선 거리 사용 (3-4-5)', () => {
  expect(computePxPerCm({ x: 0, y: 0 }, { x: 300, y: 400 }, 250)).toBe(2)
})
test.each([0, -10, NaN, Infinity])('길이 %s 는 RangeError', (len) => {
  expect(() => computePxPerCm({ x: 0, y: 0 }, { x: 10, y: 0 }, len)).toThrow(RangeError)
})
test('두 점이 같으면 RangeError', () => {
  expect(() => computePxPerCm({ x: 5, y: 5 }, { x: 5, y: 5 }, 100)).toThrow(RangeError)
})
test('좌표가 NaN이면 RangeError', () => {
  expect(() => computePxPerCm({ x: NaN, y: 0 }, { x: 10, y: 0 }, 100)).toThrow(RangeError)
})
test('cm↔px 왕복', () => {
  expect(pxToCm(cmToPx(123, 2.4), 2.4)).toBeCloseTo(123)
})
