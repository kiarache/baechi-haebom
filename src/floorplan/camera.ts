import type { Point } from '../model/types'

export const MIN_ZOOM = 1
export const MAX_ZOOM = 5
export const ZOOM_BUTTON_FACTOR = 1.25
export const WHEEL_ZOOM_FACTOR = 1.15
export const PAN_DRAG_THRESHOLD_PX = 6

export type Camera = { zoom: number; x: number; y: number }

export const DEFAULT_CAMERA: Camera = { zoom: 1, x: 0, y: 0 }

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

// 확대 상태에서 도면 바깥 여백이 보이지 않도록 이동 범위를 제한한다.
export function clampPan(pan: Point, zoom: number, stageW: number, stageH: number): Point {
  if (zoom <= 1) return { x: 0, y: 0 }
  return {
    x: clamp(pan.x, stageW - stageW * zoom, 0),
    y: clamp(pan.y, stageH - stageH * zoom, 0),
  }
}

// focalScreen 아래의 도면 좌표가 그대로 유지되도록 카메라를 확대·축소한다.
export function zoomAtPoint(
  camera: Camera,
  nextZoom: number,
  focalScreen: Point,
  stageW: number,
  stageH: number,
): Camera {
  const zoom = clamp(nextZoom, MIN_ZOOM, MAX_ZOOM)
  const ratio = zoom / camera.zoom
  const raw = {
    x: focalScreen.x - (focalScreen.x - camera.x) * ratio,
    y: focalScreen.y - (focalScreen.y - camera.y) * ratio,
  }
  return { zoom, ...clampPan(raw, zoom, stageW, stageH) }
}

export function panBy(
  camera: Camera,
  dx: number,
  dy: number,
  stageW: number,
  stageH: number,
): Camera {
  if (camera.zoom <= 1) return camera
  return {
    zoom: camera.zoom,
    ...clampPan({ x: camera.x + dx, y: camera.y + dy }, camera.zoom, stageW, stageH),
  }
}

export function pinchGestureCamera(
  startCamera: Camera,
  p1Start: Point,
  p2Start: Point,
  p1Now: Point,
  p2Now: Point,
  stageW: number,
  stageH: number,
): Camera {
  const dStart = Math.hypot(p2Start.x - p1Start.x, p2Start.y - p1Start.y)
  if (dStart <= 0) return startCamera
  const dNow = Math.hypot(p2Now.x - p1Now.x, p2Now.y - p1Now.y)
  const midStart = { x: (p1Start.x + p2Start.x) / 2, y: (p1Start.y + p2Start.y) / 2 }
  const midNow = { x: (p1Now.x + p2Now.x) / 2, y: (p1Now.y + p2Now.y) / 2 }
  const zoom = clamp(startCamera.zoom * (dNow / dStart), MIN_ZOOM, MAX_ZOOM)
  const ratio = zoom / startCamera.zoom
  const raw = {
    x: midNow.x - (midStart.x - startCamera.x) * ratio,
    y: midNow.y - (midStart.y - startCamera.y) * ratio,
  }
  return { zoom, ...clampPan(raw, zoom, stageW, stageH) }
}

export function screenToImage(screenPt: Point, camera: Camera, baseView: number): Point {
  const scale = baseView * camera.zoom
  return {
    x: (screenPt.x - camera.x) / scale,
    y: (screenPt.y - camera.y) / scale,
  }
}

export function clampDragPosToFloorplan(
  screenPos: Point,
  camera: Camera,
  baseView: number,
  floorplanW: number,
  floorplanH: number,
): Point {
  const scale = baseView * camera.zoom
  return {
    x: clamp(screenPos.x, camera.x, camera.x + floorplanW * scale),
    y: clamp(screenPos.y, camera.y, camera.y + floorplanH * scale),
  }
}

export function viewportCenterInImage(
  camera: Camera,
  baseView: number,
  stageW: number,
  stageH: number,
  floorplanW: number,
  floorplanH: number,
): Point {
  if (baseView <= 0) return { x: floorplanW / 2, y: floorplanH / 2 }
  const center = screenToImage({ x: stageW / 2, y: stageH / 2 }, camera, baseView)
  return {
    x: clamp(center.x, 0, floorplanW),
    y: clamp(center.y, 0, floorplanH),
  }
}

export function isDefaultCamera(camera: Camera): boolean {
  return camera.zoom <= MIN_ZOOM && camera.x === 0 && camera.y === 0
}
