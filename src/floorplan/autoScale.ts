import type { Point } from '../model/types'
import type { Gray, Tick } from './ticks'
import { findTicks, ticksInBand } from './ticks'

// OCR이 읽은 단어 하나. bbox는 회전을 되돌린 원본 이미지 px 좌표다.
export type OcrWord = {
  text: string
  confidence: number
  bbox: { x0: number; y0: number; x1: number; y1: number }
  vertical: boolean
}

// 자동 축척이 제안하는 두 점과 길이. 실제 적용은 사용자가 확인한 뒤에만 한다.
export type ScaleProposal = {
  a: Point
  b: Point
  lengthCm: number
  checkLengthCm: number
  diffRatio: number
}

// OCR 신뢰도가 이 값 미만인 숫자는 오독 가능성이 높아 후보에서 뺀다.
const MIN_CONFIDENCE = 80
// 숫자 bbox 중앙에서 위아래(세로 숫자는 좌우) 이만큼 떨어진 띠에서 눈금을 찾는다.
const BAND_HALF_PX = 30
const MIN_MM = 300
const MAX_MM = 30000
// 가로·세로 두 축척의 상대 차이가 이 값을 넘으면 한쪽을 잘못 읽은 것으로 본다.
const MAX_SCALE_DIFF = 0.02
const DIMENSION_TEXT = /^\d{3,5}$/

type Candidate = { mm: number; a: Point; b: Point; lengthPx: number }

function wordMm(word: OcrWord): number | null {
  if (!DIMENSION_TEXT.test(word.text)) return null
  if (!Number.isFinite(word.confidence) || word.confidence < MIN_CONFIDENCE) return null
  const mm = Number(word.text)
  if (mm < MIN_MM || mm > MAX_MM) return null
  return mm
}

function bboxCenter(word: OcrWord): Point {
  return {
    x: (word.bbox.x0 + word.bbox.x1) / 2,
    y: (word.bbox.y0 + word.bbox.y1) / 2,
  }
}

// 가로 숫자: 숫자 중앙 y의 띠에서 세로 눈금을 찾고, 숫자 중앙 x의 좌우로 가장 가까운
// 눈금 두 개를 치수선 양 끝으로 쓴다.
function horizontalSegment(word: OcrWord, ticks: Tick[]): { a: Point; b: Point } | null {
  const center = bboxCenter(word)
  const band = ticksInBand(
    ticks,
    'vertical',
    center.y - BAND_HALF_PX,
    center.y + BAND_HALF_PX,
  )
  let left: Tick | null = null
  let right: Tick | null = null
  for (const tick of band) {
    if (tick.pos < center.x && (left === null || tick.pos > left.pos)) left = tick
    if (tick.pos > center.x && (right === null || tick.pos < right.pos)) right = tick
  }
  if (left === null || right === null) return null
  return {
    a: { x: left.pos, y: (left.start + left.end) / 2 },
    b: { x: right.pos, y: (right.start + right.end) / 2 },
  }
}

// 세로 숫자: 숫자 중앙 x의 띠에서 가로 눈금을 찾고, 숫자 중앙 y의 위아래로 가장 가까운
// 눈금 두 개를 쓴다.
function verticalSegment(word: OcrWord, ticks: Tick[]): { a: Point; b: Point } | null {
  const center = bboxCenter(word)
  const band = ticksInBand(
    ticks,
    'horizontal',
    center.x - BAND_HALF_PX,
    center.x + BAND_HALF_PX,
  )
  let above: Tick | null = null
  let below: Tick | null = null
  for (const tick of band) {
    if (tick.pos < center.y && (above === null || tick.pos > above.pos)) above = tick
    if (tick.pos > center.y && (below === null || tick.pos < below.pos)) below = tick
  }
  if (above === null || below === null) return null
  return {
    a: { x: (above.start + above.end) / 2, y: above.pos },
    b: { x: (below.start + below.end) / 2, y: below.pos },
  }
}

// 한 방향에서 값이 가장 큰 숫자(전체 치수)의 후보를 고른다. 양쪽 눈금을 찾지 못한
// 숫자는 후보가 아니다.
function largestCandidate(
  words: OcrWord[],
  ticks: Tick[],
  vertical: boolean,
): Candidate | null {
  let best: Candidate | null = null
  for (const word of words) {
    if (word.vertical !== vertical) continue
    const mm = wordMm(word)
    if (mm === null) continue
    const segment = vertical ? verticalSegment(word, ticks) : horizontalSegment(word, ticks)
    if (segment === null) continue
    const lengthPx = Math.hypot(segment.b.x - segment.a.x, segment.b.y - segment.a.y)
    if (!(lengthPx > 0)) continue
    if (best === null || mm > best.mm) {
      best = { mm, a: segment.a, b: segment.b, lengthPx }
    }
  }
  return best
}

// 도면 숫자와 눈금으로 축척 점·길이를 제안한다. 가로·세로 전체 치수에서 구한 축척이
// 2% 이내로 맞을 때만 반환하고, 그 외에는 null.
export function proposeScale(words: OcrWord[], gray: Gray): ScaleProposal | null {
  const ticks = findTicks(gray)
  const horizontal = largestCandidate(words, ticks, false)
  const vertical = largestCandidate(words, ticks, true)
  if (horizontal === null || vertical === null) return null
  const kH = horizontal.lengthPx / (horizontal.mm / 10)
  const kV = vertical.lengthPx / (vertical.mm / 10)
  if (!(kH > 0) || !Number.isFinite(kV)) return null
  const diffRatio = Math.abs(kH - kV) / kH
  if (diffRatio > MAX_SCALE_DIFF) return null
  return {
    a: horizontal.a,
    b: horizontal.b,
    lengthCm: horizontal.mm / 10,
    checkLengthCm: vertical.mm / 10,
    diffRatio,
  }
}
