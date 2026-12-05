import { expect, test } from 'vitest'
import type { OcrWord } from './autoScale'
import { proposeScale } from './autoScale'
import type { Gray } from './ticks'

const WIDTH = 700
const HEIGHT = 900

function whiteGray(): Gray {
  return { width: WIDTH, height: HEIGHT, data: new Uint8Array(WIDTH * HEIGHT).fill(255) }
}

// x, y에서 시작하는 w×h 사각형을 검게 칠한다.
function fillRect(g: Gray, x: number, y: number, w: number, h: number): void {
  for (let row = y; row < y + h; row += 1) {
    for (let col = x; col < x + w; col += 1) {
      g.data[row * g.width + col] = 0
    }
  }
}

function ocrWord(
  text: string,
  confidence: number,
  bbox: { x0: number; y0: number; x1: number; y1: number },
  vertical = false,
): OcrWord {
  return { text, confidence, bbox, vertical }
}

type SceneOptions = {
  verticalSegmentPx?: number
  horizontalTickRight?: boolean
  includeVerticalWord?: boolean
  horizontalConfidence?: number
}

// a) 전체 가로 치수 3700mm(눈금 279px) + 전체 세로 치수 7400mm(눈금 558px)를 그린 합성 도면.
function scene(options: SceneOptions = {}): { gray: Gray; words: OcrWord[] } {
  const {
    verticalSegmentPx = 558,
    horizontalTickRight = true,
    includeVerticalWord = true,
    horizontalConfidence = 91,
  } = options
  const gray = whiteGray()
  // 3700mm 가로 치수선: 세로 눈금 두 개가 279px 떨어져 있다(50.5 ~ 329.5).
  fillRect(gray, 50, 30, 2, 25)
  if (horizontalTickRight) fillRect(gray, 329, 30, 2, 25)
  // 7400mm 세로 치수선: 가로 눈금 두 개가 558px 떨어져 있다(200.5 ~ 758.5).
  fillRect(gray, 300, 200, 25, 2)
  fillRect(gray, 300, 200 + verticalSegmentPx, 25, 2)
  const words: OcrWord[] = [ocrWord('3700', horizontalConfidence, { x0: 150, y0: 28, x1: 200, y1: 48 })]
  if (includeVerticalWord) {
    // 세로 숫자는 시계 방향 90° 회전된 이미지에서 읽어 원본 좌표로 되돌린 bbox다.
    words.push(ocrWord('7400', 88, { x0: 300, y0: 430, x1: 320, y1: 480 }, true))
  }
  return { gray, words }
}

test('a) 가로·세로 전체 치수의 축척이 같으면 제안을 돌려준다', () => {
  const { gray, words } = scene()
  const proposal = proposeScale(words, gray)
  expect(proposal).not.toBeNull()
  // 두 점은 3700mm 숫자 좌우의 세로 눈금 위치(가운데 높이)다.
  expect(proposal?.a.x).toBeCloseTo(50.5, 5)
  expect(proposal?.a.y).toBeCloseTo(42, 5)
  expect(proposal?.b.x).toBeCloseTo(329.5, 5)
  expect(proposal?.b.y).toBeCloseTo(42, 5)
  expect(proposal?.lengthCm).toBe(370)
  expect(proposal?.checkLengthCm).toBe(740)
  expect(proposal?.diffRatio).toBeLessThan(0.001)
})

test('b) 가로·세로 축척 차이가 5%면 null', () => {
  // 586 / 740 = 0.7919, 279 / 370 = 0.7541 → 차이 약 5%.
  const { gray, words } = scene({ verticalSegmentPx: 586 })
  expect(proposeScale(words, gray)).toBeNull()
})

test('c) 세로 숫자가 없으면 null', () => {
  const { gray, words } = scene({ includeVerticalWord: false })
  expect(proposeScale(words, gray)).toBeNull()
})

test('d) 신뢰도 50인 숫자는 후보에서 무시한다', () => {
  const { gray, words } = scene({ horizontalConfidence: 50 })
  expect(proposeScale(words, gray)).toBeNull()
})

test('e) 숫자 한쪽에 눈금이 없으면 그 숫자는 후보에서 빠진다', () => {
  const { gray, words } = scene({ horizontalTickRight: false })
  expect(proposeScale(words, gray)).toBeNull()
})

test('눈금이 하나도 없으면 null', () => {
  const gray = whiteGray()
  const words = [ocrWord('3700', 95, { x0: 150, y0: 28, x1: 200, y1: 48 })]
  expect(proposeScale(words, gray)).toBeNull()
})
