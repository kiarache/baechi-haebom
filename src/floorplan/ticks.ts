import type { Point } from '../model/types'

// 밝기 한 채널(0~255)만 담은 회색조 이미지. 좌표는 모두 이미지 px이다.
export type Gray = { width: number; height: number; data: Uint8Array }

// 이 값보다 어두우면 "어두움"으로 본다. 도면의 검은 선·글자·눈금이 여기에 들어간다.
const DARK_THRESHOLD = 200
// 눈금은 짧고 가는 선이다. 18px 미만(글자 높이 약 12px)과 60px 초과(벽·긴 선)는 제외한다.
const MIN_TICK_LENGTH = 18
const MAX_TICK_LENGTH = 60
// 인접한 열/행(간격 2px 이하)을 하나의 눈금으로 묶는다.
const MERGE_GAP = 2
// 눈금 가운데 높이에서 이만큼 떨어진 좌우(또는 위아래) 픽셀이 밝아야 가는 눈금으로 인정한다.
const SIDE_GAP = 4

export type Axis = 'vertical' | 'horizontal'

// 세로 눈금이면 pos가 x, start~end가 y 구간. 가로 눈금이면 pos가 y, start~end가 x 구간.
export type Tick = { axis: Axis; pos: number; start: number; end: number }

type TickGroup = { positions: number[]; start: number; end: number; lastPos: number }

// RGBA를 밝기 L = 0.299R + 0.587G + 0.114B 한 채널로 바꾼다.
export function toGray(rgba: {
  width: number
  height: number
  data: Uint8ClampedArray
}): Gray {
  const { width, height, data } = rgba
  const gray = new Uint8Array(width * height)
  for (let i = 0, j = 0; i < gray.length; i += 1, j += 4) {
    gray[i] = Math.round(0.299 * data[j] + 0.587 * data[j + 1] + 0.114 * data[j + 2])
  }
  return { width, height, data: gray }
}

function columnTicks(gray: Gray, x0: number, x1: number): Tick[] {
  const { width, height, data } = gray
  const ticks: Tick[] = []
  for (let x = x0; x <= x1; x += 1) {
    let y = 0
    while (y < height) {
      if (data[y * width + x] >= DARK_THRESHOLD) {
        y += 1
        continue
      }
      const start = y
      while (y < height && data[y * width + x] < DARK_THRESHOLD) y += 1
      const length = y - start
      if (length < MIN_TICK_LENGTH || length > MAX_TICK_LENGTH) continue
      // 가운데 높이의 좌우 4px가 모두 밝아야 가는 눈금이다. 굵은 벽은 여기서 걸러진다.
      if (x - SIDE_GAP < 0 || x + SIDE_GAP >= width) continue
      const mid = Math.floor((start + y - 1) / 2)
      if (
        data[mid * width + x - SIDE_GAP] < DARK_THRESHOLD ||
        data[mid * width + x + SIDE_GAP] < DARK_THRESHOLD
      ) {
        continue
      }
      ticks.push({ axis: 'vertical', pos: x, start, end: y - 1 })
    }
  }
  return ticks
}

function rowTicks(gray: Gray, y0: number, y1: number): Tick[] {
  const { width, height, data } = gray
  const ticks: Tick[] = []
  for (let y = y0; y <= y1; y += 1) {
    let x = 0
    while (x < width) {
      if (data[y * width + x] >= DARK_THRESHOLD) {
        x += 1
        continue
      }
      const start = x
      while (x < width && data[y * width + x] < DARK_THRESHOLD) x += 1
      const length = x - start
      if (length < MIN_TICK_LENGTH || length > MAX_TICK_LENGTH) continue
      // 가운데 폭의 위아래 4px가 모두 밝아야 가는 눈금이다.
      if (y - SIDE_GAP < 0 || y + SIDE_GAP >= height) continue
      const mid = Math.floor((start + x - 1) / 2)
      if (
        data[(y - SIDE_GAP) * width + mid] < DARK_THRESHOLD ||
        data[(y + SIDE_GAP) * width + mid] < DARK_THRESHOLD
      ) {
        continue
      }
      ticks.push({ axis: 'horizontal', pos: y, start, end: x - 1 })
    }
  }
  return ticks
}

// 간격 2px 이하이면서 구간이 겹치는 열/행을 하나로 묶고 위치·구간의 평균을 낸다.
function mergeTicks(candidates: Tick[], axis: Axis): Tick[] {
  if (candidates.length === 0) return []
  const runsByPos = new Map<number, { start: number; end: number }[]>()
  for (const candidate of candidates) {
    const runs = runsByPos.get(candidate.pos)
    if (runs === undefined) {
      runsByPos.set(candidate.pos, [{ start: candidate.start, end: candidate.end }])
    } else {
      runs.push({ start: candidate.start, end: candidate.end })
    }
  }
  const positions = [...runsByPos.keys()].sort((a, b) => a - b)
  const groups: TickGroup[] = []
  const live = new Set<TickGroup>()
  let open: TickGroup[] = []
  for (const pos of positions) {
    // 3px 이상 떨어진 이전 열/행은 더 이상 이어지지 않는다.
    open = open.filter(group => pos - group.lastPos <= MERGE_GAP)
    for (const run of runsByPos.get(pos) ?? []) {
      const hits = open.filter(group => run.start <= group.end && run.end >= group.start)
      if (hits.length === 0) {
        const group: TickGroup = { positions: [pos], start: run.start, end: run.end, lastPos: pos }
        groups.push(group)
        live.add(group)
        open.push(group)
        continue
      }
      // 한 구간이 여러 그룹을 이으면 하나로 합친다.
      const group = hits[0]
      group.positions.push(pos)
      group.start = Math.min(group.start, run.start)
      group.end = Math.max(group.end, run.end)
      group.lastPos = pos
      for (let i = 1; i < hits.length; i += 1) {
        const other = hits[i]
        group.positions.push(...other.positions)
        group.start = Math.min(group.start, other.start)
        group.end = Math.max(group.end, other.end)
        live.delete(other)
        open = open.filter(openGroup => openGroup !== other)
      }
    }
  }
  return groups
    .filter(group => live.has(group))
    .map(group => ({
      axis,
      pos: group.positions.reduce((sum, value) => sum + value, 0) / group.positions.length,
      start: group.start,
      end: group.end,
    }))
}

// 이미지 전체에서 눈금 후보를 한 번에 찾는다. 자동 축척이 숫자마다 띠 안의 눈금을
// 골라야 해서, 숫자 수만큼 전체 이미지를 다시 훑지 않도록 미리 계산해 둔다.
export function findTicks(gray: Gray): Tick[] {
  const { width, height, data } = gray
  if (width <= 0 || height <= 0 || data.length < width * height) return []
  return [
    ...mergeTicks(columnTicks(gray, 0, width - 1), 'vertical'),
    ...mergeTicks(rowTicks(gray, 0, height - 1), 'horizontal'),
  ]
}

// 눈금 선분이 [bandStart, bandEnd] 구간과 겹치면 그 띠에 속한 눈금으로 본다.
// 자동 축척에서 숫자 bbox 중앙 ±30px 띠를 넘겨 쓴다.
export function ticksInBand(
  ticks: Tick[],
  axis: Axis,
  bandStart: number,
  bandEnd: number,
): Tick[] {
  if (!Number.isFinite(bandStart) || !Number.isFinite(bandEnd)) return []
  const low = Math.min(bandStart, bandEnd)
  const high = Math.max(bandStart, bandEnd)
  return ticks.filter(
    tick => tick.axis === axis && tick.start <= high && tick.end >= low,
  )
}

function distanceToTick(tick: Tick, point: Point): number {
  const offset = point[tick.axis === 'vertical' ? 'x' : 'y'] - tick.pos
  const along = point[tick.axis === 'vertical' ? 'y' : 'x']
  const gap = along < tick.start ? tick.start - along : along > tick.end ? along - tick.end : 0
  return Math.hypot(offset, gap)
}

// p에서 radiusPx 안의 가장 가까운 눈금 선분에 붙인 점을 돌려준다. 없으면 null.
export function snapToTick(gray: Gray, p: Point, radiusPx: number): Point | null {
  const { width, height, data } = gray
  if (
    width <= 0 ||
    height <= 0 ||
    data.length < width * height ||
    !Number.isFinite(p.x) ||
    !Number.isFinite(p.y) ||
    !Number.isFinite(radiusPx) ||
    radiusPx <= 0
  ) {
    return null
  }
  // 병합이 이어질 수 있도록 반경보다 2px 넓게 훑는다.
  const x0 = Math.max(0, Math.floor(p.x - radiusPx) - MERGE_GAP)
  const x1 = Math.min(width - 1, Math.ceil(p.x + radiusPx) + MERGE_GAP)
  const y0 = Math.max(0, Math.floor(p.y - radiusPx) - MERGE_GAP)
  const y1 = Math.min(height - 1, Math.ceil(p.y + radiusPx) + MERGE_GAP)
  const ticks = [
    ...mergeTicks(columnTicks(gray, x0, x1), 'vertical'),
    ...mergeTicks(rowTicks(gray, y0, y1), 'horizontal'),
  ]
  let best: Tick | null = null
  let bestDistance = Number.POSITIVE_INFINITY
  for (const tick of ticks) {
    const distance = distanceToTick(tick, p)
    if (distance <= radiusPx && distance < bestDistance) {
      best = tick
      bestDistance = distance
    }
  }
  if (best === null) return null
  if (best.axis === 'vertical') {
    return { x: best.pos, y: (best.start + best.end) / 2 }
  }
  return { x: (best.start + best.end) / 2, y: best.pos }
}
