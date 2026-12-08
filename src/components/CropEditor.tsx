import { useEffect, useRef, useState } from 'react'
import type { PointerEvent as ReactPointerEvent } from 'react'
import type {
  CropHandle,
  NormalizedRect,
  QuarterRotation,
} from '../floorplan/cropTransform'
import {
  computeOutputDimensions,
  isFullCrop,
  renderRotatedPreview,
  resizeCropRect,
  rotatedDimensions,
} from '../floorplan/cropTransform'

export type CropEditorProps = {
  source: CanvasImageSource
  srcW: number
  srcH: number
  rotation: QuarterRotation
  crop: NormalizedRect
  canChangePage: boolean
  onRotate: (delta: -90 | 90) => void
  onCropChange: (next: NormalizedRect) => void
  onResetCrop: () => void
  onBackToPages?: () => void
  onCancel: () => void
  onApply: () => void
  renderPreview?: typeof renderRotatedPreview
}

type DragState = {
  pointerId: number
  handle: CropHandle
  startX: number
  startY: number
  startCrop: NormalizedRect
  rectW: number
  rectH: number
}

type HandlePlacement = { handle: CropHandle; left: string; top: string }

const HANDLE_LABELS: Record<CropHandle, string> = {
  move: '자르기 영역 이동',
  nw: '왼쪽 위 모서리 조절',
  n: '위쪽 변 조절',
  ne: '오른쪽 위 모서리 조절',
  e: '오른쪽 변 조절',
  se: '오른쪽 아래 모서리 조절',
  s: '아래쪽 변 조절',
  sw: '왼쪽 아래 모서리 조절',
  w: '왼쪽 변 조절',
}

const HANDLES: HandlePlacement[] = [
  { handle: 'nw', left: '0%', top: '0%' },
  { handle: 'n', left: '50%', top: '0%' },
  { handle: 'ne', left: '100%', top: '0%' },
  { handle: 'e', left: '100%', top: '50%' },
  { handle: 'se', left: '100%', top: '100%' },
  { handle: 's', left: '50%', top: '100%' },
  { handle: 'sw', left: '0%', top: '100%' },
  { handle: 'w', left: '0%', top: '50%' },
]

export function CropEditor({
  source,
  srcW,
  srcH,
  rotation,
  crop,
  canChangePage,
  onRotate,
  onCropChange,
  onResetCrop,
  onBackToPages,
  onCancel,
  onApply,
  renderPreview,
}: CropEditorProps) {
  const viewportRef = useRef<HTMLDivElement | null>(null)
  const stageRef = useRef<HTMLDivElement | null>(null)
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const dragRef = useRef<DragState | null>(null)
  const [stageSize, setStageSize] = useState<{ w: number; h: number } | null>(null)

  const rotated = rotatedDimensions(srcW, srcH, rotation)
  const output = computeOutputDimensions(srcW, srcH, rotation, crop)

  // 뷰포트 안에서 회전된 도면 비율을 유지한 채 정확히 맞는 표시 크기를 잰다.
  useEffect(() => {
    const viewport = viewportRef.current
    if (viewport === null) return
    const measure = () => {
      const rect = viewport.getBoundingClientRect()
      if (rect.width <= 0 || rect.height <= 0) return
      const ratio = rotated.w / rotated.h
      let w = rect.width
      let h = w / ratio
      if (h > rect.height) {
        h = rect.height
        w = h * ratio
      }
      setStageSize({ w, h })
    }
    measure()
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', measure)
      return () => window.removeEventListener('resize', measure)
    }
    const observer = new ResizeObserver(measure)
    observer.observe(viewport)
    return () => observer.disconnect()
  }, [rotated.w, rotated.h])

  // 회전이 바뀔 때마다 미리보기 캔버스를 다시 그린다.
  useEffect(() => {
    const canvas = canvasRef.current
    if (canvas === null) return
    try {
      ;(renderPreview ?? renderRotatedPreview)(canvas, source, srcW, srcH, rotation)
    } catch {
      // 미리보기를 그릴 수 없는 환경에서도 최종 확정은 시도할 수 있게 둔다.
    }
  }, [renderPreview, source, srcW, srcH, rotation])

  const handlePointerDown = (event: ReactPointerEvent<HTMLElement>, handle: CropHandle) => {
    event.stopPropagation()
    const stage = stageRef.current
    if (stage === null) return
    const rect = stage.getBoundingClientRect()
    if (rect.width <= 0 || rect.height <= 0) return
    event.currentTarget.setPointerCapture?.(event.pointerId)
    dragRef.current = {
      pointerId: event.pointerId,
      handle,
      startX: event.clientX,
      startY: event.clientY,
      startCrop: crop,
      rectW: rect.width,
      rectH: rect.height,
    }
  }

  const handlePointerMove = (event: ReactPointerEvent<HTMLElement>) => {
    const drag = dragRef.current
    if (drag === null || drag.pointerId !== event.pointerId) return
    const dx = (event.clientX - drag.startX) / drag.rectW
    const dy = (event.clientY - drag.startY) / drag.rectH
    onCropChange(resizeCropRect(drag.startCrop, drag.handle, dx, dy))
  }

  const handlePointerEnd = (event: ReactPointerEvent<HTMLElement>) => {
    const drag = dragRef.current
    if (drag !== null && drag.pointerId === event.pointerId) dragRef.current = null
  }

  const pointerHandlers = (handle: CropHandle) => ({
    onPointerDown: (event: ReactPointerEvent<HTMLElement>) => handlePointerDown(event, handle),
    onPointerMove: handlePointerMove,
    onPointerUp: handlePointerEnd,
    onPointerCancel: handlePointerEnd,
  })

  const maskStyle = { background: 'rgba(15, 23, 42, 0.55)' }
  const cropBottom = crop.y + crop.h
  const cropRight = crop.x + crop.w

  return (
    <div className="crop-editor">
      <div className="crop-viewport">
        <div ref={viewportRef} className="crop-viewport-inner">
          <div
            ref={stageRef}
            className="crop-stage"
            style={
              stageSize === null
                ? { aspectRatio: `${rotated.w} / ${rotated.h}` }
                : { width: `${stageSize.w}px`, height: `${stageSize.h}px` }
            }
          >
            <canvas ref={canvasRef} className="crop-preview" aria-label="도면 미리보기" />
            <div className="crop-overlay">
              <div
                className="crop-mask crop-mask-top"
                style={{
                  ...maskStyle,
                  left: 0,
                  top: 0,
                  width: '100%',
                  height: `${crop.y * 100}%`,
                }}
              />
              <div
                className="crop-mask crop-mask-bottom"
                style={{
                  ...maskStyle,
                  left: 0,
                  top: `${cropBottom * 100}%`,
                  width: '100%',
                  height: `${(1 - cropBottom) * 100}%`,
                }}
              />
              <div
                className="crop-mask crop-mask-left"
                style={{
                  ...maskStyle,
                  left: 0,
                  top: `${crop.y * 100}%`,
                  width: `${crop.x * 100}%`,
                  height: `${crop.h * 100}%`,
                }}
              />
              <div
                className="crop-mask crop-mask-right"
                style={{
                  ...maskStyle,
                  left: `${cropRight * 100}%`,
                  top: `${crop.y * 100}%`,
                  width: `${(1 - cropRight) * 100}%`,
                  height: `${crop.h * 100}%`,
                }}
              />
              <div
                className="crop-box"
                aria-label={HANDLE_LABELS.move}
                style={{
                  left: `${crop.x * 100}%`,
                  top: `${crop.y * 100}%`,
                  width: `${crop.w * 100}%`,
                  height: `${crop.h * 100}%`,
                }}
                {...pointerHandlers('move')}
              >
                <span className="crop-guide crop-guide-v" style={{ left: '33.333%' }} />
                <span className="crop-guide crop-guide-v" style={{ left: '66.666%' }} />
                <span className="crop-guide crop-guide-h" style={{ top: '33.333%' }} />
                <span className="crop-guide crop-guide-h" style={{ top: '66.666%' }} />
                {HANDLES.map(({ handle, left, top }) => (
                  <span
                    key={handle}
                    className={`crop-handle crop-handle-${handle}`}
                    aria-label={HANDLE_LABELS[handle]}
                    style={{ left, top }}
                    {...pointerHandlers(handle)}
                  />
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
      <div className="prep-modal-actions">
        <button type="button" onClick={() => onRotate(-90)}>
          ↺ 왼쪽 90°
        </button>
        <button type="button" onClick={() => onRotate(90)}>
          ↻ 오른쪽 90°
        </button>
        <button type="button" onClick={onResetCrop} disabled={isFullCrop(crop)}>
          영역 초기화
        </button>
        {canChangePage && onBackToPages !== undefined && (
          <button type="button" onClick={onBackToPages}>
            다른 페이지
          </button>
        )}
        <span className="crop-output">
          출력 {output.w} × {output.h}px
        </span>
        <button type="button" onClick={onCancel}>
          취소
        </button>
        <button type="button" className="prep-modal-primary" onClick={onApply}>
          이 도면 사용
        </button>
      </div>
    </div>
  )
}
