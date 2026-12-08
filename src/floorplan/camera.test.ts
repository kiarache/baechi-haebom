import { describe, expect, test } from 'vitest'
import {
  DEFAULT_CAMERA,
  MAX_ZOOM,
  MIN_ZOOM,
  clampDragPosToFloorplan,
  clampPan,
  isDefaultCamera,
  panBy,
  pinchGestureCamera,
  screenToImage,
  viewportCenterInImage,
  zoomAtPoint,
} from './camera'

describe('camera 순수 수학', () => {
  test('clampPan은 zoom<=1에서 원점을 반환하고 확대 시 도면 경계 안으로 자른다', () => {
    expect(clampPan({ x: -50, y: 20 }, 1, 800, 600)).toEqual({ x: 0, y: 0 })
    expect(clampPan({ x: 50, y: -2000 }, 2, 800, 600)).toEqual({ x: 0, y: -600 })
    expect(clampPan({ x: -1200, y: 30 }, 2, 800, 600)).toEqual({ x: -800, y: 0 })
  })

  test('zoomAtPoint는 초점 아래 도면 좌표를 고정하고 MIN~MAX 범위로 제한한다', () => {
    const focal = { x: 200, y: 150 }
    const before = screenToImage(focal, DEFAULT_CAMERA, 0.5)
    const zoomed = zoomAtPoint(DEFAULT_CAMERA, 2, focal, 800, 600)
    const after = screenToImage(focal, zoomed, 0.5)
    expect(after.x).toBeCloseTo(before.x, 6)
    expect(after.y).toBeCloseTo(before.y, 6)

    expect(zoomAtPoint(DEFAULT_CAMERA, 99, focal, 800, 600).zoom).toBe(MAX_ZOOM)
    expect(zoomAtPoint(zoomed, 0.2, focal, 800, 600)).toEqual({ zoom: MIN_ZOOM, x: 0, y: 0 })
  })

  test('panBy는 zoom=1에서 무변경이고 확대 시 경계 안에서 이동한다', () => {
    expect(panBy(DEFAULT_CAMERA, -40, -40, 800, 600)).toBe(DEFAULT_CAMERA)
    const cam = { zoom: 2, x: -100, y: -100 }
    expect(panBy(cam, -900, 200, 800, 600)).toEqual({ zoom: 2, x: -800, y: 0 })
  })

  test('pinchGestureCamera는 두 손가락 확대·축소·동시 이동을 계산하고 거리 0은 방어한다', () => {
    const cam = pinchGestureCamera(
      DEFAULT_CAMERA,
      { x: 100, y: 100 },
      { x: 200, y: 100 },
      { x: 50, y: 100 },
      { x: 250, y: 100 },
      800,
      600,
    )
    expect(cam.zoom).toBeCloseTo(2, 6)
    expect(cam.x).toBeCloseTo(-150, 6)
    expect(cam.y).toBeCloseTo(-100, 6)

    expect(
      pinchGestureCamera(
        DEFAULT_CAMERA,
        { x: 100, y: 100 },
        { x: 100, y: 100 },
        { x: 100, y: 100 },
        { x: 200, y: 100 },
        800,
        600,
      ),
    ).toBe(DEFAULT_CAMERA)
  })

  test('clampDragPosToFloorplan과 viewportCenterInImage는 확대·이동된 카메라를 반영한다', () => {
    const cam = { zoom: 2, x: -400, y: -300 }
    // baseView=0.5, floorplan=1600x1200 -> stage=800x600, effectiveScale=1.0
    expect(clampDragPosToFloorplan({ x: -500, y: 2000 }, cam, 0.5, 1600, 1200)).toEqual({
      x: -400,
      y: 900,
    })
    expect(viewportCenterInImage(DEFAULT_CAMERA, 0.5, 800, 600, 1600, 1200)).toEqual({
      x: 800,
      y: 600,
    })
    expect(viewportCenterInImage(cam, 0.5, 800, 600, 1600, 1200)).toEqual({
      x: 800,
      y: 600,
    })
    expect(viewportCenterInImage({ zoom: 2, x: 0, y: 0 }, 0.5, 800, 600, 1600, 1200)).toEqual({
      x: 400,
      y: 300,
    })
    expect(isDefaultCamera(DEFAULT_CAMERA)).toBe(true)
    expect(isDefaultCamera(cam)).toBe(false)
  })
})
