import { useCallback, useEffect, useReducer, useRef, useState } from 'react'
import type { DragEvent } from 'react'
import type Konva from 'konva'
import './App.css'
import { FloorplanPrepModal } from './components/FloorplanPrepModal'
import type { PrepSource } from './components/FloorplanPrepModal'
import { FurniturePanel } from './components/FurniturePanel'
import { ItemToolbar } from './components/ItemToolbar'
import { LayoutBar } from './components/LayoutBar'
import { PlanCanvas } from './components/PlanCanvas'
import type { Segment } from './components/PlanCanvas'
import { PwaBanner } from './components/PwaBanner'
import { TopBar } from './components/TopBar'
import type { PreparedFloorplan } from './floorplan/cropTransform'
import {
  classifyFloorplanFile,
  extractClipboardFile,
  hasDraggedFiles,
  isEditableEventTarget,
  UNSUPPORTED_FILE_MESSAGE,
} from './floorplan/fileInput'
import { dataUrlToGray, loadImageFile } from './floorplan/loadImage'
import type { PdfSession } from './floorplan/pdfToImage'
import { proposeScale } from './floorplan/autoScale'
import type { ScaleProposal } from './floorplan/autoScale'
import { readDimensionNumbers } from './floorplan/ocr'
import { createDoorItem, createItem, resolveClearanceCm, resolveDoorHinge } from './model/items'
import { getProjectLayouts } from './model/layouts'
import { computePxPerCm, pxToCm } from './model/scale'
import type { DoorHinge, Point } from './model/types'
import { usePwaInstall } from './pwa/usePwaInstall'
import { usePwaUpdate } from './pwa/usePwaUpdate'
import { initialState, projectReducer } from './state/projectReducer'
import { loadProject, saveProject } from './storage/projectStore'

const DISCLAIMER = 'LH와 무관한 비공식 서비스입니다. 배치 결과는 참고용이며 실측이 필요합니다.'
const LOADING_STATUS = '불러오는 중…'
const CALIBRATE_HINT_EMPTY = '치수선 한쪽 끝을 누르세요.'
const CALIBRATE_HINT_ONE = '반대쪽 끝을 누르세요.'
const CALIBRATE_HINT_TWO = '점을 끌어서 위치를 맞춘 뒤 길이를 입력하세요.'
const CALIBRATE_ERROR = '길이는 0보다 커야 하고 두 점은 달라야 합니다.'
const CALIBRATE_DONE =
  '축척을 맞췄습니다. "치수 재기"로 다른 벽을 재서 확인해 보세요.'
const MEASURE_STATUS = '잴 두 점을 차례로 누르세요.'
const MEASURE_HINT_ONE = '반대쪽 끝을 누르세요.'
const MEASURE_HINT_TWO = '점을 끌어서 위치를 맞추세요.'
const AUTO_SCALE_BUSY = '도면 숫자를 읽는 중… (처음 한 번 약 8MB를 내려받습니다)'
const AUTO_SCALE_FAILED = '자동으로 찾지 못했습니다. 두 점을 직접 찍어 주세요.'
const AUTO_SCALE_OFFLINE =
  '오프라인 상태에서는 자동 축척을 사용할 수 없습니다. 두 점을 직접 찍어 주세요.'
const INSTALL_SUCCESS = '앱을 설치했습니다.'
const SAME_POINTS_ERROR = '두 점이 같습니다. 다른 두 점을 눌러 주세요.'
const SAVE_QUOTA_ERROR = '저장 공간이 부족합니다. 더 작은 평면도 이미지를 사용해 주세요.'
const SAVE_UNAVAILABLE_ERROR = '이 브라우저에서는 저장할 수 없습니다.'
const SAVE_SUCCESS = '저장했습니다.'
const EXPORT_EMPTY_ERROR = '먼저 평면도를 올려 주세요.'
const EXPORT_NO_STAGE_ERROR = '내보낼 화면이 없습니다.'
const EXPORT_FILENAME = 'baechi-haebom.png'

const EMPTY_SEGMENT: Segment = { a: null, b: null }

function saveErrorMessage(reason: 'quota' | 'unavailable'): string {
  return reason === 'quota' ? SAVE_QUOTA_ERROR : SAVE_UNAVAILABLE_ERROR
}

type Mode = 'edit' | 'calibrate' | 'measure'
type LengthUnit = 'cm' | 'mm'

function calibrateHint(segment: Segment): string {
  if (segment.a === null) return CALIBRATE_HINT_EMPTY
  if (segment.b === null) return CALIBRATE_HINT_ONE
  return CALIBRATE_HINT_TWO
}

function measureHint(segment: Segment): string {
  if (segment.a === null) return MEASURE_STATUS
  if (segment.b === null) return MEASURE_HINT_ONE
  return MEASURE_HINT_TWO
}

function segmentDistancePx(segment: Segment): number | null {
  if (segment.a === null || segment.b === null) return null
  return Math.hypot(segment.b.x - segment.a.x, segment.b.y - segment.a.y)
}

// 측정은 저장하지 않고 상태 문구로만 보여 준다. 두 점을 끄는 동안에도 매번 다시 계산한다.
function measureStatus(segment: Segment, pxPerCm: number): string {
  if (segment.a === null) return MEASURE_STATUS
  if (segment.b === null) return MEASURE_HINT_ONE
  const distancePx = segmentDistancePx(segment) ?? 0
  if (distancePx === 0) return SAME_POINTS_ERROR
  const cm = pxToCm(distancePx, pxPerCm)
  return `측정 길이: ${cm.toFixed(1)}cm (${(cm * 10).toFixed(0)}mm)`
}

// 저장된 calibration의 길이(cm)를 입력칸 기본 단위인 mm로 표시한다.
function lengthMmValue(lengthCm: number): string {
  return String(Number((lengthCm * 10).toFixed(3)))
}

// OCR 자동 축척 결과 안내. mm는 소수점 없이 보여 준다.
function autoScaleMessage(proposal: ScaleProposal): string {
  const mm = Math.round(proposal.lengthCm * 10)
  const checkMm = Math.round(proposal.checkLengthCm * 10)
  const diff = (proposal.diffRatio * 100).toFixed(1)
  return `가로 ${mm}mm 선을 찾았습니다(세로 ${checkMm}mm로 확인, 차이 ${diff}%). 점 위치를 확인하고 맞으면 적용을 누르세요.`
}

function App() {
  // 저장된 프로젝트가 있으면 그 상태로 시작한다(없으면 빈 프로젝트).
  const [state, dispatch] = useReducer(projectReducer, initialState, () => {
    const saved = loadProject()
    return saved === null ? initialState : { ...initialState, project: saved, selectedId: null }
  })
  const [mode, setMode] = useState<Mode>('edit')
  const [status, setStatus] = useState('')
  // 축척 점·측정 점을 눈금에 붙일지 여부. 화면 설정이라 저장하지 않는다.
  const [magnet, setMagnet] = useState(true)
  // 여유 공간 표시도 화면 세션 설정이라 저장하지 않는다.
  const [showClearance, setShowClearance] = useState(true)
  const viewportCenterRef = useRef<Point | null>(null)
  // 축척·측정에 쓰는 두 점. 좌표는 모두 이미지 px이며 App이 유일한 소유자다.
  const [segment, setSegment] = useState<Segment>(EMPTY_SEGMENT)
  const [lengthValue, setLengthValue] = useState('')
  const [lengthUnit, setLengthUnit] = useState<LengthUnit>('mm')
  const [autoScaleBusy, setAutoScaleBusy] = useState(false)
  // 진행 중인 자동 축척 결과를 무시하기 위한 시퀀스. 취소·새 업로드·모드 이탈에서 올린다.
  const autoScaleSeqRef = useRef(0)
  const handleInstalled = useCallback(() => setStatus(INSTALL_SUCCESS), [])
  const pwaInstall = usePwaInstall({ onInstalled: handleInstalled })
  const pwaUpdate = usePwaUpdate()
  const { promptInstall } = pwaInstall
  const handleInstall = useCallback(() => {
    void promptInstall()
  }, [promptInstall])
  const stageRef = useRef<Konva.Stage | null>(null)
  // PNG 내보내기의 pixelRatio = 1 / view. 리렌더 없이 최신 배율만 참조한다.
  const viewRef = useRef(1)
  const floorplan = state.project.floorplan
  const pxPerCm = floorplan?.pxPerCm ?? null
  const canMeasure = pxPerCm !== null
  const addDisabled = floorplan === null || pxPerCm === null
  const selectedItem =
    state.project.items.find(item => item.id === state.selectedId) ?? null
  const { layouts, activeLayoutId } = getProjectLayouts(state.project)
  const showLayoutBar = floorplan !== null || layouts.length > 1
  const canUndo = mode === 'edit' && state.past.length > 0
  const canRedo = mode === 'edit' && state.future.length > 0

  // 프로젝트가 바뀔 때마다 디바운스 없이 즉시 저장한다. 저장 성공은 다른
  // 안내 문구를 지우지 않고, 실패했을 때만 이유를 표시한다.
  useEffect(() => {
    const result = saveProject(state.project)
    if (result.ok) return
    // oxlint-disable-next-line react-hooks/set-state-in-effect -- 저장 실패를 사용자에게 알리는 상태 변경이다.
    setStatus(saveErrorMessage(result.reason))
  }, [state.project])

  const handleViewChange = useCallback((nextView: number) => {
    viewRef.current = nextView
  }, [])

  // 확대·이동 중 새 가구·문을 현재 보이는 화면 중앙에 놓기 위해 최신 중심만 기억한다.
  const handleViewportCenterChange = useCallback((centerPx: Point) => {
    viewportCenterRef.current = centerPx
  }, [])

  // 진행 중인 자동 축척이 있으면 결과를 버린다.
  const invalidateAutoScale = useCallback(() => {
    autoScaleSeqRef.current += 1
    setAutoScaleBusy(false)
  }, [])

  const handleSave = useCallback(() => {
    const result = saveProject(state.project)
    setStatus(result.ok ? SAVE_SUCCESS : saveErrorMessage(result.reason))
  }, [state.project])

  const handleExport = useCallback(() => {
    if (floorplan === null) {
      setStatus(EXPORT_EMPTY_ERROR)
      return
    }
    // 선택 강조선과 축척 점·치수선이 PNG에 남지 않도록 먼저 edit 모드로 돌아간다.
    dispatch({ type: 'select', id: null })
    if (mode !== 'edit') setMode('edit')
    // 모드 전환이 화면에 반영된 다음 프레임에 그려야 핸들이 PNG에 남지 않는다.
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        const stage = stageRef.current
        if (stage === null) {
          setStatus(EXPORT_NO_STAGE_ERROR)
          return
        }
        // 화면 카메라와 무관하게 전체 평면도를 100% 기준 원본 해상도로 캡처한다.
        const view = viewRef.current
        const baseView = view > 0 && Number.isFinite(view) ? view : 1
        const prevPos = stage.position()
        const prevScale = { x: stage.scaleX(), y: stage.scaleY() }
        let dataUrl: string
        try {
          stage.position({ x: 0, y: 0 })
          stage.scale({ x: baseView, y: baseView })
          stage.batchDraw()
          const pixelRatio = Math.max(1, 1 / baseView)
          dataUrl = stage.toDataURL({ pixelRatio })
        } finally {
          stage.position(prevPos)
          stage.scale(prevScale)
          stage.batchDraw()
        }
        const link = document.createElement('a')
        link.href = dataUrl
        link.download = EXPORT_FILENAME
        document.body.appendChild(link)
        link.click()
        link.remove()
      })
    })
  }, [floorplan, mode])

  // 로딩 중 다른 파일을 고르면 마지막에 고른 파일만 반영한다.
  const uploadSeqRef = useRef(0)
  const [prepSource, setPrepSource] = useState<PrepSource | null>(null)
  const prepSourceRef = useRef<PrepSource | null>(null)
  const [draggingFiles, setDraggingFiles] = useState(false)
  const dragDepthRef = useRef(0)

  // 준비 모달이 소유한 원본 이미지 ObjectURL·PDF 문서를 닫을 때 정리한다.
  const disposePrepSource = useCallback((source: PrepSource | null) => {
    if (source === null) return
    if (source.kind === 'image') {
      source.image.cleanup()
      return
    }
    void source.session.destroy()
  }, [])

  useEffect(
    () => () => {
      disposePrepSource(prepSourceRef.current)
    },
    [disposePrepSource],
  )

  const openPrepSource = useCallback(
    (next: PrepSource) => {
      const previous = prepSourceRef.current
      prepSourceRef.current = next
      setPrepSource(next)
      disposePrepSource(previous)
    },
    [disposePrepSource],
  )

  const handleFile = useCallback(
    async (file: File) => {
      const seq = ++uploadSeqRef.current
      const kind = classifyFloorplanFile(file)
      if (kind === 'unsupported') {
        setStatus(UNSUPPORTED_FILE_MESSAGE)
        return
      }
      invalidateAutoScale()
      setStatus(LOADING_STATUS)

      if (kind === 'pdf') {
        let session: PdfSession | null = null
        try {
          // pdf.js(약 1MB)는 PDF를 올릴 때만 불러온다.
          const pdfModule = await import('./floorplan/pdfToImage')
          session = await pdfModule.openPdfSession(file)
          const initialPage = session.pageCount === 1 ? await session.renderPage(1) : null
          if (seq !== uploadSeqRef.current) {
            await session.destroy()
            return
          }
          openPrepSource({ kind: 'pdf', session, initialPage })
          setStatus('')
        } catch (error) {
          if (session !== null) await session.destroy()
          if (seq !== uploadSeqRef.current) return
          setStatus(
            error instanceof Error ? error.message : '파일을 불러오지 못했습니다.',
          )
        }
        return
      }

      try {
        const loaded = await loadImageFile(file)
        if (seq !== uploadSeqRef.current) {
          loaded.cleanup()
          return
        }
        openPrepSource({ kind: 'image', image: loaded })
        setStatus('')
      } catch (error) {
        if (seq !== uploadSeqRef.current) return
        // 실패해도 기존 평면도는 그대로 두고 상태 문구만 바꾼다.
        setStatus(error instanceof Error ? error.message : '파일을 불러오지 못했습니다.')
      }
    },
    [invalidateAutoScale, openPrepSource],
  )

  const handleApplyPrepared = useCallback(
    (prepared: PreparedFloorplan) => {
      invalidateAutoScale()
      dispatch({
        type: 'setFloorplan',
        imageDataUrl: prepared.dataUrl,
        widthPx: prepared.widthPx,
        heightPx: prepared.heightPx,
      })
      setMode('edit')
      setSegment(EMPTY_SEGMENT)
      setLengthValue('')
      setStatus('')
      viewportCenterRef.current = null
      const current = prepSourceRef.current
      prepSourceRef.current = null
      setPrepSource(null)
      disposePrepSource(current)
    },
    [disposePrepSource, invalidateAutoScale],
  )

  const handleCancelPrep = useCallback(() => {
    // 진행 중인 로딩 결과가 모달을 다시 열지 못하게 한다.
    uploadSeqRef.current += 1
    const current = prepSourceRef.current
    prepSourceRef.current = null
    setPrepSource(null)
    disposePrepSource(current)
    setStatus('')
  }, [disposePrepSource])

  // 클립보드 이미지·PDF 붙여넣기. 입력 중이거나 텍스트만 붙여넣을 때는 가로채지 않는다.
  useEffect(() => {
    const handlePaste = (event: ClipboardEvent) => {
      if (prepSource !== null) return
      if (isEditableEventTarget(event.target)) return
      const extracted = extractClipboardFile(event.clipboardData)
      if (extracted.kind === 'file') {
        event.preventDefault()
        void handleFile(extracted.file)
        return
      }
      if (extracted.kind === 'unsupported') {
        event.preventDefault()
        setStatus(UNSUPPORTED_FILE_MESSAGE)
      }
    }
    window.addEventListener('paste', handlePaste)
    return () => window.removeEventListener('paste', handlePaste)
  }, [handleFile, prepSource])

  const handleDragEnter = (event: DragEvent<HTMLDivElement>) => {
    if (!hasDraggedFiles(event.dataTransfer)) return
    dragDepthRef.current += 1
    if (prepSource === null) setDraggingFiles(true)
  }

  const handleDragOver = (event: DragEvent<HTMLDivElement>) => {
    if (!hasDraggedFiles(event.dataTransfer)) return
    // 브라우저가 이미지·PDF를 새 탭으로 여는 기본 동작을 막는다.
    event.preventDefault()
  }

  const handleDragLeave = (event: DragEvent<HTMLDivElement>) => {
    if (!hasDraggedFiles(event.dataTransfer)) return
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1)
    if (dragDepthRef.current === 0) setDraggingFiles(false)
  }

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    dragDepthRef.current = 0
    setDraggingFiles(false)
    if (hasDraggedFiles(event.dataTransfer)) event.preventDefault()
    if (prepSource !== null) return
    const file = event.dataTransfer.files[0]
    if (file !== undefined) void handleFile(file)
  }


  // 새 가구·문은 현재 보이는 뷰포트 중심(도면 경계 안)에 놓는다. 좌표·크기는 cm로 저장한다.
  const spawnPointCm = useCallback(() => {
    if (floorplan === null || floorplan.pxPerCm === null) return { xCm: 0, yCm: 0 }
    const center = viewportCenterRef.current ?? {
      x: floorplan.widthPx / 2,
      y: floorplan.heightPx / 2,
    }
    return {
      xCm: pxToCm(center.x, floorplan.pxPerCm),
      yCm: pxToCm(center.y, floorplan.pxPerCm),
    }
  }, [floorplan])

  const handleAddItem = useCallback(
    (spec: { name: string; wCm: number; dCm: number }) => {
      if (floorplan === null || floorplan.pxPerCm === null) return
      dispatch({ type: 'addItem', item: createItem(spec, spawnPointCm()) })
    },
    [floorplan, spawnPointCm],
  )

  const handleAddDoor = useCallback(
    (spec: { name: string; wCm: number; hinge: DoorHinge }) => {
      if (floorplan === null || floorplan.pxPerCm === null) return
      dispatch({ type: 'addItem', item: createDoorItem(spec, spawnPointCm()) })
    },
    [floorplan, spawnPointCm],
  )

  const handleCalibrate = useCallback(() => {
    if (floorplan === null) {
      setStatus('먼저 평면도를 올려 주세요.')
      return
    }
    invalidateAutoScale()
    // 저장된 축척 기준선이 있으면 그 두 점과 길이를 그대로 불러와 이어서 고친다.
    const saved = floorplan.calibration
    setMode('calibrate')
    setSegment(saved === null ? EMPTY_SEGMENT : { a: saved.a, b: saved.b })
    setLengthUnit('mm')
    setLengthValue(saved === null ? '' : lengthMmValue(saved.lengthCm))
    setStatus('')
  }, [floorplan, invalidateAutoScale])

  const handleMeasure = useCallback(() => {
    if (floorplan === null || floorplan.pxPerCm === null) return
    invalidateAutoScale()
    setMode('measure')
    setSegment(EMPTY_SEGMENT)
    setLengthValue('')
    setStatus(MEASURE_STATUS)
  }, [floorplan, invalidateAutoScale])

  const handleCancelMode = useCallback(() => {
    invalidateAutoScale()
    setMode('edit')
    setSegment(EMPTY_SEGMENT)
    setLengthValue('')
    setStatus('')
  }, [invalidateAutoScale])

  // 자동 축척: OCR로 도면 숫자를 읽고 눈금으로 두 점을 찾아 폼만 채운다.
  // 자동 적용은 하지 않고, 사용자가 점 위치를 확인한 뒤 적용을 누른다.
  const handleAutoScale = useCallback(async () => {
    if (floorplan === null) return
    // OCR 엔진은 CDN에서 내려받으므로 오프라인에서는 시도조차 하지 않는다.
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      setStatus(AUTO_SCALE_OFFLINE)
      return
    }
    const seq = ++autoScaleSeqRef.current
    setAutoScaleBusy(true)
    setStatus(AUTO_SCALE_BUSY)
    try {
      const [words, gray] = await Promise.all([
        readDimensionNumbers(floorplan.imageDataUrl, floorplan.widthPx, floorplan.heightPx),
        dataUrlToGray(floorplan.imageDataUrl, floorplan.widthPx, floorplan.heightPx),
      ])
      if (seq !== autoScaleSeqRef.current) return
      const proposal = proposeScale(words, gray)
      if (proposal === null) {
        setStatus(AUTO_SCALE_FAILED)
        return
      }
      setSegment({ a: proposal.a, b: proposal.b })
      setLengthUnit('mm')
      setLengthValue(lengthMmValue(proposal.lengthCm))
      setStatus(autoScaleMessage(proposal))
    } catch {
      if (seq !== autoScaleSeqRef.current) return
      setStatus(
        typeof navigator !== 'undefined' && navigator.onLine === false
          ? AUTO_SCALE_OFFLINE
          : AUTO_SCALE_FAILED,
      )
    } finally {
      if (seq === autoScaleSeqRef.current) setAutoScaleBusy(false)
    }
  }, [floorplan])

  // 두 점을 찍거나 끌 때마다 호출된다. 측정 모드에서만 상태 문구를 실시간으로 갱신한다.
  const handleSegmentChange = useCallback(
    (next: Segment) => {
      setSegment(next)
      if (mode !== 'measure' || floorplan === null || floorplan.pxPerCm === null) return
      setStatus(measureStatus(next, floorplan.pxPerCm))
    },
    [mode, floorplan],
  )

  const handleResetSegment = useCallback(() => {
    setSegment(EMPTY_SEGMENT)
    setStatus(mode === 'measure' ? MEASURE_STATUS : '')
  }, [mode])

  // Esc로 모드에서 빠져나오고, 편집 모드에서는 선택 가구 단축키를 처리한다.
  // 입력 중에는 단축키를 가로채지 않는다.
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      // 준비 모달이 열려 있으면 뒤쪽 캔버스 단축키를 모두 막는다(Esc는 모달이 처리).
      if (prepSource !== null) return
      const key = event.key.toLowerCase()
      const command = (event.ctrlKey || event.metaKey) && !event.altKey
      if (mode === 'edit' && command && !isEditableEventTarget(event.target)) {
        if (key === 'z' && !event.shiftKey) {
          event.preventDefault()
          dispatch({ type: 'undo' })
          return
        }
        if ((key === 'z' && event.shiftKey) || (key === 'y' && !event.shiftKey)) {
          event.preventDefault()
          dispatch({ type: 'redo' })
          return
        }
      }
      if (event.key === 'Escape') {
        if (mode !== 'edit') handleCancelMode()
        return
      }
      if (mode !== 'edit' || state.selectedId === null) return
      if (event.ctrlKey || event.metaKey || event.altKey) return
      const target = event.target
      if (target instanceof HTMLElement) {
        const tagName = target.tagName
        if (
          tagName === 'INPUT' ||
          tagName === 'SELECT' ||
          tagName === 'TEXTAREA' ||
          target.isContentEditable
        ) {
          return
        }
      }
      if (event.key === 'r' || event.key === 'R') {
        event.preventDefault()
        dispatch({ type: 'rotateItem', id: state.selectedId })
        return
      }
      if (event.key === 'Delete' || event.key === 'Backspace') {
        event.preventDefault()
        dispatch({ type: 'deleteItem', id: state.selectedId })
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [mode, handleCancelMode, state.selectedId, prepSource])

  const handleApplyCalibration = useCallback(() => {
    invalidateAutoScale()
    const a: Point | null = segment.a
    const b: Point | null = segment.b
    if (a === null || b === null) return
    const raw = lengthValue.trim() === '' ? Number.NaN : Number(lengthValue)
    const lengthCm = lengthUnit === 'mm' ? raw / 10 : raw
    let nextPxPerCm: number
    try {
      nextPxPerCm = computePxPerCm(a, b, lengthCm)
    } catch (error) {
      if (error instanceof RangeError) {
        // 폼은 그대로 두고 다시 입력하게 한다.
        setStatus(CALIBRATE_ERROR)
        return
      }
      throw error
    }
    dispatch({
      type: 'setScale',
      pxPerCm: nextPxPerCm,
      calibration: { a, b, lengthCm },
    })
    setSegment(EMPTY_SEGMENT)
    setLengthValue('')
    setMode('edit')
    setStatus(CALIBRATE_DONE)
  }, [segment, lengthUnit, lengthValue, invalidateAutoScale])

  const calibrateReady = segment.a !== null && segment.b !== null

  return (
    <div
      className="app"
      onDragEnter={handleDragEnter}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      <TopBar
        onFile={handleFile}
        onCalibrate={handleCalibrate}
        onMeasure={handleMeasure}
        canMeasure={canMeasure}
        onCancel={handleCancelMode}
        canCancel={mode !== 'edit'}
        onSave={handleSave}
        onExport={handleExport}
        status={status}
        magnet={magnet}
        onMagnetChange={setMagnet}
        showClearance={showClearance}
        onShowClearanceChange={setShowClearance}
        canInstall={pwaInstall.canPromptInstall}
        onInstall={handleInstall}
        canUndo={canUndo}
        canRedo={canRedo}
        onUndo={() => dispatch({ type: 'undo' })}
        onRedo={() => dispatch({ type: 'redo' })}
      />
      <PwaBanner
        needRefresh={pwaUpdate.needRefresh}
        onApplyUpdate={() => void pwaUpdate.applyUpdate()}
        onDismissUpdate={pwaUpdate.dismissUpdate}
        showIosGuide={pwaInstall.showIosGuide}
        onDismissIosGuide={pwaInstall.dismissIosGuide}
      />
      {showLayoutBar && (
        <LayoutBar
          layouts={layouts}
          activeLayoutId={activeLayoutId}
          disabled={mode !== 'edit'}
          onSelect={id => dispatch({ type: 'switchLayout', id })}
          onAdd={() => dispatch({ type: 'addLayout' })}
          onDuplicate={() => dispatch({ type: 'duplicateLayout' })}
          onRename={(id, name) => dispatch({ type: 'renameLayout', id, name })}
          onDelete={id => dispatch({ type: 'deleteLayout', id })}
        />
      )}
      {mode === 'calibrate' && (
        <form
          className="calibrate-form"
          onSubmit={event => {
            event.preventDefault()
            handleApplyCalibration()
          }}
        >
          <span className="calibrate-form-title">벽 길이</span>
          <input
            type="number"
            inputMode="decimal"
            min="0"
            step="any"
            value={lengthValue}
            onChange={event => setLengthValue(event.target.value)}
            aria-label="벽 길이"
            autoFocus
          />
          <select
            value={lengthUnit}
            onChange={event => setLengthUnit(event.target.value === 'cm' ? 'cm' : 'mm')}
            aria-label="길이 단위"
          >
            <option value="mm">mm</option>
            <option value="cm">cm</option>
          </select>
          <button type="button" onClick={handleAutoScale} disabled={autoScaleBusy}>
            자동 축척
          </button>
          <button type="submit" disabled={!calibrateReady || autoScaleBusy}>
            적용
          </button>
          <button type="button" onClick={handleResetSegment} disabled={autoScaleBusy}>
            점 다시 찍기
          </button>
          <button type="button" onClick={handleCancelMode}>
            취소
          </button>
          <span className="calibrate-form-hint">{calibrateHint(segment)}</span>
        </form>
      )}
      {mode === 'measure' && (
        <div className="calibrate-form">
          <span className="calibrate-form-title">치수 재기</span>
          <button type="button" onClick={handleResetSegment}>
            점 다시 찍기
          </button>
          <button type="button" onClick={handleCancelMode}>
            완료
          </button>
          <span className="calibrate-form-hint">{measureHint(segment)}</span>
        </div>
      )}
      <div className="app-body">
        <FurniturePanel
          onAdd={handleAddItem}
          disabled={addDisabled}
          onAddDoor={handleAddDoor}
        />
        <main className="app-canvas">
          <PlanCanvas
            state={state}
            dispatch={dispatch}
            mode={mode}
            segment={segment}
            magnet={magnet}
            onSegmentChange={handleSegmentChange}
            onViewChange={handleViewChange}
            stageRef={stageRef}
            showClearance={showClearance}
            onViewportCenterChange={handleViewportCenterChange}
          />
          {selectedItem !== null && (
            <ItemToolbar
              key={`${selectedItem.id}:${selectedItem.name}:${selectedItem.wCm}:${selectedItem.dCm}:${selectedItem.color ?? 'purple'}:${resolveClearanceCm(selectedItem)}:${resolveDoorHinge(selectedItem)}`}
              item={selectedItem}
              onRotate={() => dispatch({ type: 'rotateItem', id: selectedItem.id })}
              onDuplicate={() => dispatch({ type: 'duplicateItem', id: selectedItem.id })}
              onDelete={() => dispatch({ type: 'deleteItem', id: selectedItem.id })}
              onUpdate={patch =>
                dispatch({ type: 'updateItem', id: selectedItem.id, patch })
              }
              onFlipHinge={() => dispatch({ type: 'flipDoorHinge', id: selectedItem.id })}
            />
          )}
        </main>
      </div>
      <footer className="app-footer">{DISCLAIMER}</footer>
      {draggingFiles && prepSource === null && (
        <div className="drop-overlay">
          <div className="drop-overlay-card">평면도 이미지 또는 PDF를 놓아 주세요</div>
        </div>
      )}
      {prepSource !== null && (
        <FloorplanPrepModal
          source={prepSource}
          onApply={handleApplyPrepared}
          onCancel={handleCancelPrep}
          onError={setStatus}
        />
      )}
    </div>
  )
}

export default App
