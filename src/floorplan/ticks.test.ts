import { expect, test } from 'vitest'
import type { Gray } from './ticks'
import { snapToTick, toGray } from './ticks'

const WIDTH = 160
const HEIGHT = 120

function whiteGray(): Gray {
  return { width: WIDTH, height: HEIGHT, data: new Uint8Array(WIDTH * HEIGHT).fill(255) }
}

// x, y에서 시작하는 w×h 사각형을 value 밝기로 칠한다.
function fillRect(g: Gray, x: number, y: number, w: number, h: number, value = 0): void {
  for (let row = y; row < y + h; row += 1) {
    for (let col = x; col < x + w; col += 1) {
      g.data[row * g.width + col] = value
    }
  }
}

test('toGray: 밝기 한 채널로 바꾼다 (L = 0.299R+0.587G+0.114B)', () => {
  const rgba = {
    width: 4,
    height: 1,
    data: new Uint8ClampedArray([
      255, 0, 0, 255, 0, 255, 0, 255, 0, 0, 255, 255, 255, 255, 255, 255,
    ]),
  }
  const gray = toGray(rgba)
  expect(gray.width).toBe(4)
  expect(gray.height).toBe(1)
  expect(Array.from(gray.data)).toEqual([76, 150, 29, 255])
})

// a) 폭 2px, 높이 25px 세로 막대(x=50~51, y=40~64)
test('세로 눈금: x는 막대 평균, y는 구간 중앙으로 붙는다', () => {
  const g = whiteGray()
  fillRect(g, 50, 40, 2, 25)
  const snapped = snapToTick(g, { x: 56, y: 55 }, 12)
  expect(snapped).not.toBeNull()
  expect(snapped?.x).toBeCloseTo(50.5, 1)
  expect(snapped?.y).toBeCloseTo(52, 1)
})

// b) 폭 2px, 길이 25px 가로 막대
test('가로 눈금: y는 막대 평균, x는 구간 중앙으로 붙는다', () => {
  const g = whiteGray()
  fillRect(g, 40, 50, 25, 2)
  const snapped = snapToTick(g, { x: 55, y: 56 }, 12)
  expect(snapped).not.toBeNull()
  expect(snapped?.x).toBeCloseTo(52, 1)
  expect(snapped?.y).toBeCloseTo(50.5, 1)
})

// c) 폭 20px 굵은 벽: 높이는 눈금 범위 안이지만 좌우 4px가 어두워 제외된다.
test('굵은 벽은 눈금이 아니다', () => {
  const g = whiteGray()
  fillRect(g, 50, 40, 20, 30)
  expect(snapToTick(g, { x: 60, y: 55 }, 40)).toBeNull()
})

// d) 높이 12px 짧은 획(숫자 높이)도 제외된다.
test('짧은 획(숫자)은 눈금이 아니다', () => {
  const g = whiteGray()
  fillRect(g, 50, 40, 2, 12)
  expect(snapToTick(g, { x: 56, y: 46 }, 20)).toBeNull()
})

// e) 반경 밖 눈금
test('반경 밖 눈금에는 붙지 않는다', () => {
  const g = whiteGray()
  fillRect(g, 50, 40, 2, 25)
  expect(snapToTick(g, { x: 80, y: 52 }, 10)).toBeNull()
})

// f) 두 눈금 중 가까운 쪽
test('반경 안에 눈금이 여럿이면 가장 가까운 쪽을 고른다', () => {
  const g = whiteGray()
  fillRect(g, 40, 40, 2, 25)
  fillRect(g, 60, 40, 2, 25)
  const snapped = snapToTick(g, { x: 52, y: 52 }, 20)
  expect(snapped).not.toBeNull()
  expect(snapped?.x).toBeCloseTo(60.5, 1)
  expect(snapped?.y).toBeCloseTo(52, 1)
})

test('눈금이 없으면 null', () => {
  expect(snapToTick(whiteGray(), { x: 10, y: 10 }, 30)).toBeNull()
})

test('이미지 밖 반경도 안전하게 null', () => {
  const g = whiteGray()
  fillRect(g, 50, 40, 2, 25)
  expect(snapToTick(g, { x: -100, y: -100 }, 10)).toBeNull()
})
