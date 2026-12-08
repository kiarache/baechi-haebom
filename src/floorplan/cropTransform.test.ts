import { describe, expect, test, vi } from 'vitest'
import {
  FULL_CROP,
  MIN_CROP_RATIO,
  applyQuarterRotationTransform,
  computeCropPixelRect,
  computeOutputDimensions,
  exportPreparedFloorplan,
  isFullCrop,
  resizeCropRect,
  rotateCropRect,
  rotateQuarter,
  rotatedDimensions,
} from './cropTransform'

describe('회전 및 자르기 좌표 수학', () => {
  test('rotateQuarter는 0/90/180/270 사이를 순환한다', () => {
    expect(rotateQuarter(0, 90)).toBe(90)
    expect(rotateQuarter(270, 90)).toBe(0)
    expect(rotateQuarter(0, -90)).toBe(270)
    expect(rotateQuarter(90, -90)).toBe(0)
  })

  test('rotatedDimensions는 90/270도에서 가로세로를 바꾼다', () => {
    expect(rotatedDimensions(1600, 900, 0)).toEqual({ w: 1600, h: 900 })
    expect(rotatedDimensions(1600, 900, 90)).toEqual({ w: 900, h: 1600 })
    expect(rotatedDimensions(1600, 900, 180)).toEqual({ w: 1600, h: 900 })
    expect(rotatedDimensions(1600, 900, 270)).toEqual({ w: 900, h: 1600 })
  })

  test('rotateCropRect는 시계/반시계 90도 회전 시 영역을 함께 돌리고 4회 회전하면 원복한다', () => {
    const rect = { x: 0.1, y: 0.2, w: 0.3, h: 0.4 }
    const cw = rotateCropRect(rect, 90)
    expect(cw.x).toBeCloseTo(0.4, 6)
    expect(cw.y).toBeCloseTo(0.1, 6)
    expect(cw.w).toBeCloseTo(0.4, 6)
    expect(cw.h).toBeCloseTo(0.3, 6)

    const back = rotateCropRect(cw, -90)
    expect(back.x).toBeCloseTo(rect.x, 6)
    expect(back.y).toBeCloseTo(rect.y, 6)
    expect(back.w).toBeCloseTo(rect.w, 6)
    expect(back.h).toBeCloseTo(rect.h, 6)

    expect(rotateCropRect(FULL_CROP, 90)).toEqual(FULL_CROP)
    expect(isFullCrop(FULL_CROP)).toBe(true)
    expect(isFullCrop(rect)).toBe(false)
  })

  test('resizeCropRect(move)는 크기를 유지하고 [0, 1] 경계로 클램프한다', () => {
    const start = { x: 0.2, y: 0.3, w: 0.5, h: 0.4 }
    expect(resizeCropRect(start, 'move', -0.9, 0.9)).toEqual({ x: 0, y: 0.6, w: 0.5, h: 0.4 })
    expect(resizeCropRect(start, 'move', 0.9, -0.9)).toEqual({ x: 0.5, y: 0, w: 0.5, h: 0.4 })
  })

  test('resizeCropRect는 8방향 핸들을 반대편 너머로 끌어도 MIN_CROP_RATIO와 [0, 1]을 지킨다', () => {
    const start = { x: 0.2, y: 0.2, w: 0.4, h: 0.4 }
    const nw = resizeCropRect(start, 'nw', 0.9, 0.9)
    expect(nw.w).toBeCloseTo(MIN_CROP_RATIO, 6)
    expect(nw.h).toBeCloseTo(MIN_CROP_RATIO, 6)
    expect(nw.x + nw.w).toBeCloseTo(0.6, 6)
    expect(nw.y + nw.h).toBeCloseTo(0.6, 6)

    const se = resizeCropRect(start, 'se', -0.9, -0.9)
    expect(se.x).toBeCloseTo(0.2, 6)
    expect(se.y).toBeCloseTo(0.2, 6)
    expect(se.w).toBeCloseTo(MIN_CROP_RATIO, 6)
    expect(se.h).toBeCloseTo(MIN_CROP_RATIO, 6)

    const outOfBounds = resizeCropRect(start, 'ne', 2, -2)
    expect(outOfBounds.x).toBeCloseTo(0.2, 6)
    expect(outOfBounds.y).toBeCloseTo(0, 6)
    expect(outOfBounds.x + outOfBounds.w).toBeCloseTo(1, 6)
    expect(outOfBounds.y + outOfBounds.h).toBeCloseTo(0.6, 6)
  })

  test('computeCropPixelRect와 computeOutputDimensions는 최소 1px과 최대 2000px을 보장한다', () => {
    expect(computeCropPixelRect(3000, 2000, { x: 0.25, y: 0.1, w: 0.5, h: 0.5 })).toEqual({
      sx: 750,
      sy: 200,
      sw: 1500,
      sh: 1000,
    })
    expect(computeCropPixelRect(10, 10, { x: 0.99, y: 0.99, w: 0.001, h: 0.001 })).toEqual({
      sx: 9,
      sy: 9,
      sw: 1,
      sh: 1,
    })
    expect(computeOutputDimensions(4000, 3000, 90, { x: 0, y: 0, w: 1, h: 1 })).toEqual({
      w: 1500,
      h: 2000,
    })
  })
})

describe('단일 패스 회전·자르기 캔버스 변환', () => {
  test('applyQuarterRotationTransform은 각도별 정확한 원점 이동과 회전을 적용한다', () => {
    const ctx = {
      translate: vi.fn(),
      rotate: vi.fn(),
    } as unknown as CanvasRenderingContext2D

    applyQuarterRotationTransform(ctx, 800, 600, 90)
    expect(ctx.translate).toHaveBeenCalledWith(600, 0)
    expect(ctx.rotate).toHaveBeenCalledWith(Math.PI / 2)

    vi.mocked(ctx.translate).mockClear()
    vi.mocked(ctx.rotate).mockClear()
    applyQuarterRotationTransform(ctx, 800, 600, 180)
    expect(ctx.translate).toHaveBeenCalledWith(800, 600)
    expect(ctx.rotate).toHaveBeenCalledWith(Math.PI)

    vi.mocked(ctx.translate).mockClear()
    vi.mocked(ctx.rotate).mockClear()
    applyQuarterRotationTransform(ctx, 800, 600, 270)
    expect(ctx.translate).toHaveBeenCalledWith(0, 800)
    expect(ctx.rotate).toHaveBeenCalledWith((Math.PI * 3) / 2)
  })

  test('exportPreparedFloorplan은 출력 캔버스 1장만 만들고 회전+자르기+2000px 축소를 한 번에 수행한다', () => {
    const calls: string[] = []
    const fakeCtx = {
      fillStyle: '',
      fillRect: vi.fn(() => calls.push('fillRect')),
      scale: vi.fn((x: number, y: number) => calls.push(`scale:${x}:${y}`)),
      translate: vi.fn((x: number, y: number) => calls.push(`translate:${x}:${y}`)),
      rotate: vi.fn((rad: number) => calls.push(`rotate:${rad.toFixed(2)}`)),
      drawImage: vi.fn(() => calls.push('drawImage')),
    }
    const fakeCanvas = {
      width: 0,
      height: 0,
      getContext: vi.fn(() => fakeCtx),
      toDataURL: vi.fn(() => 'data:image/jpeg;base64,OK'),
    }
    const createSpy = vi
      .spyOn(document, 'createElement')
      .mockReturnValue(fakeCanvas as unknown as HTMLCanvasElement)

    const result = exportPreparedFloorplan(
      {} as CanvasImageSource,
      4000,
      2000,
      90,
      { x: 0.25, y: 0.25, w: 0.5, h: 0.5 },
    )

    expect(createSpy).toHaveBeenCalledTimes(1)
    expect(result).toEqual({
      dataUrl: 'data:image/jpeg;base64,OK',
      widthPx: 1000,
      heightPx: 2000,
    })
    expect(fakeCanvas.width).toBe(1000)
    expect(fakeCanvas.height).toBe(2000)
    expect(fakeCtx.fillStyle).toBe('#ffffff')
    expect(fakeCanvas.toDataURL).toHaveBeenCalledWith('image/jpeg', 0.85)
    expect(calls).toEqual([
      'fillRect',
      'scale:1:1',
      'translate:-500:-1000',
      'translate:2000:0',
      `rotate:${(Math.PI / 2).toFixed(2)}`,
      'drawImage',
    ])
  })
})
