import type * as React from 'react'
import { useEffect, useRef, useState } from 'react'
import type Konva from 'konva'
import { Group, Image as KonvaImage, Layer, Rect, Stage, Text } from 'react-konva'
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

export function PlanCanvas({
  state,
  dispatch,
  mode,
  stageRef,
  onViewChange,
}: PlanCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const [containerWidth, setContainerWidth] = useState(0)
  const [loadedImage, setLoadedImage] = useState<{ dataUrl: string; image: HTMLImageElement } | null>(
    null,
  )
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

  const handleStageClick = (event: Konva.KonvaEventObject<MouseEvent | TouchEvent>) => {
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
            onClick={handleStageClick}
            onTap={handleStageClick}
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
                      onClick={() => handleSelect(item.id)}
                      onTap={() => handleSelect(item.id)}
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
