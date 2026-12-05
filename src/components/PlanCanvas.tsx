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
import type { Action, State } from '../state/projectReducer'

export type PlanCanvasProps = {
  state: State
  dispatch: (a: Action) => void
  mode: 'edit' | 'calibrate' | 'measure'
  onTwoPoints?: (a: Point, b: Point) => void
  stageRef: React.RefObject<Konva.Stage | null>
  onViewChange?: (view: number) => void
}

const EMPTY_MESSAGE = '평면도 이미지나 PDF를 올려 주세요.'
const SCALE_HINT = '먼저 축척을 맞춰 주세요'
const MARKER_RADIUS = 6
const MARKER_STROKE_WIDTH = 2

export function PlanCanvas({
  state,
  dispatch,
  mode,
  onTwoPoints,
  stageRef,
  onViewChange,
}: PlanCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const [containerWidth, setContainerWidth] = useState(0)
  const [loadedImage, setLoadedImage] = useState<{ dataUrl: string; image: HTMLImageElement } | null>(
    null,
  )
  // 두 점 찍기 진행 상태. 어느 모드에서 찍은 점인지 함께 저장해, 모드가 바뀐
  // 첫 렌더부터 파생 값이 비어 보이게 한다(아래 effect가 상태도 정리한다).
  const [picked, setPicked] = useState<{
    mode: 'edit' | 'calibrate' | 'measure'
    first: Point | null
    segment: { a: Point; b: Point } | null
  }>({ mode, first: null, segment: null })
  const picking = mode === 'calibrate' || mode === 'measure'
  const firstPoint = picked.mode === mode ? picked.first : null
  const lastSegment = picked.mode === mode ? picked.segment : null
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

  const lastViewRef = useRef(0)
  useEffect(() => {
    if (view <= 0 || lastViewRef.current === view) return
    lastViewRef.current = view
    onViewChange?.(view)
  }, [view, onViewChange])

  // 모드가 바뀌면(적용·취소·측정 완료 포함) 찍던 점과 완성된 선분을 지운다.
  useEffect(() => {
    // oxlint-disable-next-line react-hooks/set-state-in-effect -- 모드 prop 변화에 내부 점 상태를 맞춘다.
    setPicked(previous =>
      previous.mode === mode && previous.first === null && previous.segment === null
        ? previous
        : { mode, first: null, segment: null },
    )
  }, [mode])

  // pointerclick 하나만 쓴다: click+tap을 같이 걸면 휴대폰에서 탭 한 번에 두 번 실행된다(Konva 문서).
  const handleStageClick = (event: Konva.KonvaEventObject<PointerEvent>) => {
    if (picking) {
      if (view <= 0) return
      const stage = stageRef.current ?? event.target.getStage()
      const pointer = stage?.getPointerPosition()
      if (pointer === null || pointer === undefined) return
      // Konva 포인터 좌표는 Stage scale이 적용되지 않은 화면 px이므로 이미지 px로 되돌린다.
      const point: Point = { x: pointer.x / view, y: pointer.y / view }
      if (!Number.isFinite(point.x) || !Number.isFinite(point.y)) return
      if (firstPoint === null) {
        setPicked({ mode, first: point, segment: null })
      } else {
        setPicked({ mode, first: null, segment: { a: firstPoint, b: point } })
        onTwoPoints?.(firstPoint, point)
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
                        fill={selected ? 'rgba(124, 58, 237, 0.34)' : 'rgba(124, 58, 237, 0.16)'}
                        stroke={selected ? '#4c1d95' : '#7c3aed'}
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
              {picking && firstPoint !== null && (
                <Circle
                  x={firstPoint.x}
                  y={firstPoint.y}
                  radius={MARKER_RADIUS / view}
                  strokeWidth={MARKER_STROKE_WIDTH / view}
                  fill="rgba(220, 38, 38, 0.9)"
                  stroke="#ffffff"
                  listening={false}
                />
              )}
              {picking && lastSegment !== null && (
                <>
                  <Line
                    points={[
                      lastSegment.a.x,
                      lastSegment.a.y,
                      lastSegment.b.x,
                      lastSegment.b.y,
                    ]}
                    stroke="#dc2626"
                    strokeWidth={MARKER_STROKE_WIDTH / view}
                    dash={[8 / view, 6 / view]}
                    listening={false}
                  />
                  <Circle
                    x={lastSegment.a.x}
                    y={lastSegment.a.y}
                    radius={MARKER_RADIUS / view}
                    strokeWidth={MARKER_STROKE_WIDTH / view}
                    fill="rgba(220, 38, 38, 0.9)"
                    stroke="#ffffff"
                    listening={false}
                  />
                  <Circle
                    x={lastSegment.b.x}
                    y={lastSegment.b.y}
                    radius={MARKER_RADIUS / view}
                    strokeWidth={MARKER_STROKE_WIDTH / view}
                    fill="rgba(220, 38, 38, 0.9)"
                    stroke="#ffffff"
                    listening={false}
                  />
                </>
              )}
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
