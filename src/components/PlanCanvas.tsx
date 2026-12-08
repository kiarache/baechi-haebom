import type * as React from 'react'
import { useEffect, useRef, useState } from 'react'
import type Konva from 'konva'
import {
  Circle,
  Group,
  Image as KonvaImage,
  Layer,
  Line,
  Rect,
  Stage,
  Text,
} from 'react-konva'
import { cmToPx, pxToCm } from '../model/scale'
import type { Point } from '../model/types'
import { getItemColorStyle } from '../model/colors'
import type { Gray } from '../floorplan/ticks'
import { snapToTick, toGray } from '../floorplan/ticks'
import type { Action, State } from '../state/projectReducer'

// 두 점 모두 이미지 px 좌표다. 축척 맞추기·치수 재기에서 공통으로 쓴다.
export type Segment = { a: Point | null; b: Point | null }

export type PlanCanvasProps = {
  state: State
  dispatch: (a: Action) => void
  mode: 'edit' | 'calibrate' | 'measure'
  segment: Segment
  magnet: boolean
  onSegmentChange: (segment: Segment) => void
  stageRef: React.RefObject<Konva.Stage | null>
  onViewChange?: (view: number) => void
}

const EMPTY_MESSAGE = '평면도 이미지나 PDF를 올리거나 끌어다 놓으세요. (붙여넣기 가능)'
const SCALE_HINT = '먼저 축척을 맞춰 주세요'
// 화면 기준 크기(px)를 view로 나누어 캔버스 좌표계에 맞춘다.
const HANDLE_RADIUS = 8
const HANDLE_STROKE_WIDTH = 2
// 손가락 터치 영역이 화면 기준 지름 44px가 되도록 하는 히트 스트로크.
// (반지름 8 + 28/2 = 22px 반지름 → 44px 지름)
const HANDLE_HIT_STROKE = 28
const HANDLE_LABEL_FONT_SIZE = 10
const SEGMENT_LINE_WIDTH = 2
// 눈금 자석 반경은 화면 기준 24px이다. 좌표 계산 전에 view로 나누어 이미지 px로 쓴다.
const MAGNET_RADIUS_SCREEN_PX = 24
const SNAP_FLASH_MS = 600
const COLOR_A = '#dc2626'
const COLOR_B = '#2563eb'
const COLOR_SEGMENT = '#475569'
const COLOR_SNAP = '#16a34a'

export function PlanCanvas({
  state,
  dispatch,
  mode,
  segment,
  magnet,
  onSegmentChange,
  stageRef,
  onViewChange,
}: PlanCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const [containerWidth, setContainerWidth] = useState(0)
  const [loadedImage, setLoadedImage] = useState<{ dataUrl: string; image: HTMLImageElement } | null>(
    null,
  )
  const picking = mode === 'calibrate' || mode === 'measure'
  const floorplan = state.project.floorplan
  const imageDataUrl = floorplan?.imageDataUrl ?? null
  const pxPerCm = floorplan?.pxPerCm ?? null
  const view =
    floorplan !== null && floorplan.widthPx > 0 && containerWidth > 0
      ? containerWidth / floorplan.widthPx
      : 0

  // 컨테이너 폭을 마운트 후 측정하고, 창·레이아웃 변화는 ResizeObserver로 따라간다.
  useEffect(() => {
    const element = containerRef.current
    if (element === null) return
    const measure = () => setContainerWidth(element.clientWidth)
    measure()
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', measure)
      return () => window.removeEventListener('resize', measure)
    }
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  // dataURL이 바뀔 때마다 새 Image를 만들어 로드한 뒤에만 Konva Image에 넘긴다.
  useEffect(() => {
    if (imageDataUrl === null) return
    const image = new window.Image()
    let cancelled = false
    image.onload = () => {
      if (!cancelled) setLoadedImage({ dataUrl: imageDataUrl, image })
    }
    image.src = imageDataUrl
    return () => {
      cancelled = true
      image.onload = null
    }
  }, [imageDataUrl])

  // 새 평면도가 로드되기 전에는 이전 이미지를 그리지 않는다.
  const backgroundImage =
    loadedImage !== null && loadedImage.dataUrl === imageDataUrl ? loadedImage.image : null

  // 눈금 탐색용 밝기 이미지는 평면도 dataURL이 바뀔 때 한 번만 계산해 둔다.
  const grayRef = useRef<Gray | null>(null)
  const [flashHandle, setFlashHandle] = useState<'a' | 'b' | null>(null)
  const flashTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const floorplanWidth = floorplan?.widthPx ?? 0
  const floorplanHeight = floorplan?.heightPx ?? 0

  useEffect(() => {
    grayRef.current = null
  }, [imageDataUrl])

  useEffect(() => {
    if (backgroundImage === null || floorplanWidth <= 0 || floorplanHeight <= 0) return
    const canvas = document.createElement('canvas')
    canvas.width = floorplanWidth
    canvas.height = floorplanHeight
    const context = canvas.getContext('2d', { willReadFrequently: true })
    if (context === null) return
    context.drawImage(backgroundImage, 0, 0, floorplanWidth, floorplanHeight)
    try {
      grayRef.current = toGray(context.getImageData(0, 0, floorplanWidth, floorplanHeight))
    } catch {
      // 캔버스를 읽을 수 없는 환경에서는 자석 없이 그대로 동작한다.
      grayRef.current = null
    }
  }, [backgroundImage, floorplanWidth, floorplanHeight])

  // 붙은 핸들은 잠깐 초록 테두리로 보여 준다.
  useEffect(
    () => () => {
      if (flashTimerRef.current !== null) clearTimeout(flashTimerRef.current)
    },
    [],
  )

  const flashSnap = (endpoint: 'a' | 'b') => {
    if (flashTimerRef.current !== null) clearTimeout(flashTimerRef.current)
    setFlashHandle(endpoint)
    flashTimerRef.current = setTimeout(() => {
      flashTimerRef.current = null
      setFlashHandle(null)
    }, SNAP_FLASH_MS)
  }

  // 반경 안에 눈금이 있으면 그 선분 위의 점으로, 없으면 원래 점 그대로 돌려준다.
  const snapPoint = (point: Point): { point: Point; snapped: boolean } => {
    if (!magnet || view <= 0) return { point, snapped: false }
    const gray = grayRef.current
    if (gray === null) return { point, snapped: false }
    const snapped = snapToTick(gray, point, MAGNET_RADIUS_SCREEN_PX / view)
    return snapped === null ? { point, snapped: false } : { point: snapped, snapped: true }
  }

  const lastViewRef = useRef(0)
  useEffect(() => {
    if (view <= 0 || lastViewRef.current === view) return
    lastViewRef.current = view
    onViewChange?.(view)
  }, [view, onViewChange])

  // pointerclick 하나만 쓴다: click+tap을 같이 걸면 휴대폰에서 탭 한 번에 두 번 실행된다(Konva 문서).
  const handleStageClick = (event: Konva.KonvaEventObject<PointerEvent>) => {
    if (picking) {
      if (view <= 0) return
      // 두 점이 모두 있으면 빈 곳 탭은 무시한다(실수로 점이 바뀌지 않게).
      if (segment.a !== null && segment.b !== null) return
      const stage = stageRef.current ?? event.target.getStage()
      const pointer = stage?.getPointerPosition()
      if (pointer === null || pointer === undefined) return
      // Konva 포인터 좌표는 Stage scale이 적용되지 않은 화면 px이므로 이미지 px로 되돌린다.
      const point: Point = { x: pointer.x / view, y: pointer.y / view }
      if (!Number.isFinite(point.x) || !Number.isFinite(point.y)) return
      const snapped = snapPoint(point)
      if (snapped.snapped) flashSnap(segment.a === null ? 'a' : 'b')
      if (segment.a === null) {
        onSegmentChange({ a: snapped.point, b: null })
      } else {
        onSegmentChange({ a: segment.a, b: snapped.point })
      }
      // 두 점 찍는 중에는 Stage 클릭으로 선택을 해제하지 않는다.
      return
    }
    if (event.target === event.target.getStage() || event.target.name() === 'floorplan') {
      dispatch({ type: 'select', id: null })
    }
  }

  const handleSelect = (id: string) => {
    if (mode !== 'edit') return
    dispatch({ type: 'select', id })
  }

  // 핸들 좌표는 Stage scale이 적용된 좌표계 안의 값이라 node.x()가 곧 이미지 px다.
  const moveHandle = (
    endpoint: 'a' | 'b',
    event: Konva.KonvaEventObject<DragEvent>,
  ) => {
    event.cancelBubble = true
    const point = { x: event.target.x(), y: event.target.y() }
    if (!Number.isFinite(point.x) || !Number.isFinite(point.y)) return
    onSegmentChange(
      endpoint === 'a' ? { a: point, b: segment.b } : { a: segment.a, b: point },
    )
  }

  // 드래그 중에는 손가락을 그대로 따라가고, 놓는 순간에만 눈금으로 붙인다.
  const endHandleDrag = (
    endpoint: 'a' | 'b',
    event: Konva.KonvaEventObject<DragEvent>,
  ) => {
    event.cancelBubble = true
    const point = { x: event.target.x(), y: event.target.y() }
    if (!Number.isFinite(point.x) || !Number.isFinite(point.y)) return
    const snapped = snapPoint(point)
    if (snapped.snapped) flashSnap(endpoint)
    onSegmentChange(
      endpoint === 'a'
        ? { a: snapped.point, b: segment.b }
        : { a: segment.a, b: snapped.point },
    )
  }

  // 핸들 탭·드래그가 Stage pointerclick(새 점 찍기)로 이어지지 않게 막는다.
  const stopBubble = (event: Konva.KonvaEventObject<Event>) => {
    event.cancelBubble = true
  }

  const renderHandle = (endpoint: 'a' | 'b', point: Point, fill: string, label: string) => (
    <Group
      key={endpoint}
      x={point.x}
      y={point.y}
      draggable
      // dragBoundFunc의 pos는 Stage scale이 적용된 화면 px이므로 view를 곱해 평면도 범위로 자른다.
      dragBoundFunc={pos => ({
        x: Math.min(Math.max(pos.x, 0), (floorplan?.widthPx ?? 0) * view),
        y: Math.min(Math.max(pos.y, 0), (floorplan?.heightPx ?? 0) * view),
      })}
      onDragStart={stopBubble}
      onDragMove={event => moveHandle(endpoint, event)}
      onDragEnd={event => endHandleDrag(endpoint, event)}
      onPointerDown={stopBubble}
      onPointerClick={stopBubble}
    >
      <Circle
        radius={HANDLE_RADIUS / view}
        fill={fill}
        stroke={flashHandle === endpoint ? COLOR_SNAP : '#ffffff'}
        strokeWidth={HANDLE_STROKE_WIDTH / view}
        hitStrokeWidth={HANDLE_HIT_STROKE / view}
      />
      {flashHandle === endpoint && (
        <Circle
          radius={(HANDLE_RADIUS + 5) / view}
          stroke={COLOR_SNAP}
          strokeWidth={(SEGMENT_LINE_WIDTH + 1) / view}
          listening={false}
        />
      )}
      <Text
        text={label}
        fontSize={HANDLE_LABEL_FONT_SIZE / view}
        fontStyle="bold"
        fill="#ffffff"
        width={(HANDLE_RADIUS * 2) / view}
        height={(HANDLE_RADIUS * 2) / view}
        offsetX={HANDLE_RADIUS / view}
        offsetY={HANDLE_RADIUS / view}
        align="center"
        verticalAlign="middle"
        listening={false}
      />
    </Group>
  )

  return (
    <div ref={containerRef} className="plan-canvas">
      {floorplan !== null && view > 0 ? (
        <>
          <Stage
            ref={stageRef}
            width={containerWidth}
            height={floorplan.heightPx * view}
            scaleX={view}
            scaleY={view}
            onPointerClick={handleStageClick}
          >
            <Layer>
              {backgroundImage !== null && (
                <KonvaImage
                  image={backgroundImage}
                  width={floorplan.widthPx}
                  height={floorplan.heightPx}
                  name="floorplan"
                />
              )}
              {pxPerCm !== null &&
                state.project.items.map(item => {
                  const wPx = cmToPx(item.wCm, pxPerCm)
                  const dPx = cmToPx(item.dCm, pxPerCm)
                  const selected = state.selectedId === item.id
                  const palette = getItemColorStyle(item.color)
                  const fontSize = Math.max(8, Math.min(16 / view, Math.min(wPx, dPx) / 3))
                  return (
                    <Group
                      key={item.id}
                      x={cmToPx(item.xCm, pxPerCm)}
                      y={cmToPx(item.yCm, pxPerCm)}
                      rotation={item.rotation}
                      draggable={mode === 'edit'}
                      // 가구 중심이 평면도 밖으로 나가 선택·삭제할 수 없게 되는 것을 막는다.
                      dragBoundFunc={pos => ({
                        x: Math.min(Math.max(pos.x, 0), containerWidth),
                        y: Math.min(Math.max(pos.y, 0), floorplan.heightPx * view),
                      })}
                      onPointerClick={() => handleSelect(item.id)}
                      onDragEnd={event => {
                        dispatch({
                          type: 'moveItem',
                          id: item.id,
                          xCm: pxToCm(event.target.x(), pxPerCm),
                          yCm: pxToCm(event.target.y(), pxPerCm),
                        })
                      }}
                    >
                      <Rect
                        width={wPx}
                        height={dPx}
                        offsetX={wPx / 2}
                        offsetY={dPx / 2}
                        fill={selected ? palette.selectedFill : palette.fill}
                        stroke={selected ? palette.selectedStroke : palette.stroke}
                        strokeWidth={selected ? 3 : 1.5}
                      />
                      <Text
                        width={wPx}
                        height={dPx}
                        offsetX={wPx / 2}
                        offsetY={dPx / 2}
                        align="center"
                        verticalAlign="middle"
                        text={`${item.name}\n${item.wCm}×${item.dCm}cm`}
                        fontSize={fontSize}
                        lineHeight={1.1}
                        fill="#1f2430"
                        listening={false}
                      />
                    </Group>
                  )
                })}
              {picking && segment.a !== null && segment.b !== null && (
                <Line
                  points={[segment.a.x, segment.a.y, segment.b.x, segment.b.y]}
                  stroke={COLOR_SEGMENT}
                  strokeWidth={SEGMENT_LINE_WIDTH / view}
                  listening={false}
                />
              )}
              {picking && segment.a !== null && renderHandle('a', segment.a, COLOR_A, 'A')}
              {picking && segment.b !== null && renderHandle('b', segment.b, COLOR_B, 'B')}
            </Layer>
          </Stage>
          {pxPerCm === null && <div className="plan-canvas-hint">{SCALE_HINT}</div>}
        </>
      ) : (
        <p className="plan-canvas-empty">{EMPTY_MESSAGE}</p>
      )}
    </div>
  )
}
