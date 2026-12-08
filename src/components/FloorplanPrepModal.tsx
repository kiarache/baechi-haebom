import { useCallback, useEffect, useRef, useState } from 'react'
import type { LoadedImage } from '../floorplan/loadImage'
import type { PdfSession, RenderedPdfPage } from '../floorplan/pdfToImage'
import type {
  NormalizedRect,
  PreparedFloorplan,
  QuarterRotation,
} from '../floorplan/cropTransform'
import {
  FULL_CROP,
  exportPreparedFloorplan,
  rotateCropRect,
  rotateQuarter,
} from '../floorplan/cropTransform'
import { CropEditor } from './CropEditor'
import { PdfPagePicker } from './PdfPagePicker'

const PREP_TITLE = '도면 준비'
const PDF_OPEN_ERROR = 'PDF를 열 수 없습니다. 암호가 걸렸거나 손상된 파일일 수 있습니다.'
const CANVAS_ERROR = '이미지를 처리할 수 없습니다.'

export type PrepSource =
  | { kind: 'image'; image: LoadedImage }
  | { kind: 'pdf'; session: PdfSession; initialPage: RenderedPdfPage | null }

export type FloorplanPrepModalProps = {
  source: PrepSource
  onApply: (prepared: PreparedFloorplan) => void
  onCancel: () => void
  onError?: (message: string) => void
  exportFloorplan?: typeof exportPreparedFloorplan
  renderPreview?: typeof import('../floorplan/cropTransform').renderRotatedPreview
}

type Step = 'select-page' | 'crop'

export function FloorplanPrepModal({
  source,
  onApply,
  onCancel,
  onError,
  exportFloorplan,
  renderPreview,
}: FloorplanPrepModalProps) {
  const [step, setStep] = useState<Step>(() =>
    source.kind === 'image' || source.initialPage !== null ? 'crop' : 'select-page',
  )
  const [selectedPage, setSelectedPage] = useState<RenderedPdfPage | null>(() =>
    source.kind === 'pdf' ? source.initialPage : null,
  )
  const [rotation, setRotation] = useState<QuarterRotation>(0)
  const [crop, setCrop] = useState<NormalizedRect>(FULL_CROP)
  const [busy, setBusy] = useState(false)
  const [modalError, setModalError] = useState('')
  const pageSeqRef = useRef(0)
  const [thumbnailCache] = useState(() => new Map<number, string>())

  // 늦게 끝난 페이지 렌더가 닫힌 모달의 상태를 덮어쓰지 않게 한다.
  useEffect(
    () => () => {
      pageSeqRef.current += 1
    },
    [],
  )

  const handleSelectPage = useCallback(
    async (pageNumber: number) => {
      if (source.kind !== 'pdf') return
      const seq = ++pageSeqRef.current
      setBusy(true)
      setModalError('')
      try {
        const page = await source.session.renderPage(pageNumber)
        if (seq !== pageSeqRef.current) return
        setSelectedPage(page)
        setRotation(0)
        setCrop(FULL_CROP)
        setStep('crop')
      } catch {
        if (seq !== pageSeqRef.current) return
        setModalError(PDF_OPEN_ERROR)
        onError?.(PDF_OPEN_ERROR)
      } finally {
        if (seq === pageSeqRef.current) setBusy(false)
      }
    },
    [source, onError],
  )

  const handleBackToPages = useCallback(() => {
    pageSeqRef.current += 1
    setBusy(false)
    setSelectedPage(null)
    setRotation(0)
    setCrop(FULL_CROP)
    setStep('select-page')
  }, [])

  const handleRotate = useCallback((delta: -90 | 90) => {
    setRotation(current => rotateQuarter(current, delta))
    setCrop(current => rotateCropRect(current, delta))
  }, [])

  const handleApply = useCallback(() => {
    if (step !== 'crop') return
    const active =
      source.kind === 'image'
        ? {
            source: source.image.source as CanvasImageSource,
            widthPx: source.image.widthPx,
            heightPx: source.image.heightPx,
          }
        : selectedPage === null
          ? null
          : {
              source: selectedPage.canvas as CanvasImageSource,
              widthPx: selectedPage.widthPx,
              heightPx: selectedPage.heightPx,
            }
    if (active === null) return
    try {
      const prepared = (exportFloorplan ?? exportPreparedFloorplan)(
        active.source,
        active.widthPx,
        active.heightPx,
        rotation,
        crop,
      )
      onApply(prepared)
    } catch (error) {
      const message = error instanceof Error ? error.message : CANVAS_ERROR
      setModalError(message)
      onError?.(message)
    }
  }, [crop, exportFloorplan, onApply, onError, rotation, selectedPage, source, step])

  // Escape는 항상 모달만 닫고, Enter는 버튼·입력에 포커스가 없을 때만 확정한다.
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        onCancel()
        return
      }
      if (event.key !== 'Enter' || step !== 'crop') return
      const target = event.target
      if (target instanceof HTMLElement) {
        const tagName = target.tagName
        if (
          tagName === 'BUTTON' ||
          tagName === 'INPUT' ||
          tagName === 'SELECT' ||
          tagName === 'TEXTAREA' ||
          tagName === 'A'
        ) {
          return
        }
      }
      event.preventDefault()
      handleApply()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [handleApply, onCancel, step])

  const cropSource =
    source.kind === 'image' ? source.image.source : selectedPage?.canvas ?? null
  const cropWidth = source.kind === 'image' ? source.image.widthPx : selectedPage?.widthPx ?? 0
  const cropHeight = source.kind === 'image' ? source.image.heightPx : selectedPage?.heightPx ?? 0

  return (
    <div className="prep-modal-backdrop">
      <div
        className="prep-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="prep-modal-title"
      >
        <header className="prep-modal-header">
          <h2 id="prep-modal-title">{PREP_TITLE}</h2>
        </header>
        {modalError !== '' && (
          <p className="prep-modal-error" role="alert">
            {modalError}
          </p>
        )}
        {step === 'select-page' && source.kind === 'pdf' && (
          <PdfPagePicker
            session={source.session}
            cache={thumbnailCache}
            busy={busy}
            onSelectPage={handleSelectPage}
            onCancel={onCancel}
          />
        )}
        {step === 'crop' && cropSource !== null && (
          <CropEditor
            source={cropSource}
            srcW={cropWidth}
            srcH={cropHeight}
            rotation={rotation}
            crop={crop}
            canChangePage={source.kind === 'pdf' && source.session.pageCount > 1}
            onRotate={handleRotate}
            onCropChange={setCrop}
            onResetCrop={() => setCrop(FULL_CROP)}
            onBackToPages={source.kind === 'pdf' ? handleBackToPages : undefined}
            onCancel={onCancel}
            onApply={handleApply}
            renderPreview={renderPreview}
          />
        )}
      </div>
    </div>
  )
}
