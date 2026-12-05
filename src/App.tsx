import { useCallback, useEffect, useReducer, useRef, useState } from 'react'
import type Konva from 'konva'
import './App.css'
import { FurniturePanel } from './components/FurniturePanel'
import { ItemToolbar } from './components/ItemToolbar'
import { PlanCanvas } from './components/PlanCanvas'
import { TopBar } from './components/TopBar'
import { imageFileToDataUrl } from './floorplan/loadImage'
import { createItem } from './model/items'
import { computePxPerCm, pxToCm } from './model/scale'
import type { Point } from './model/types'
import { initialState, projectReducer } from './state/projectReducer'
import { loadProject, saveProject } from './storage/projectStore'

const DISCLAIMER = 'LH와 무관한 비공식 서비스입니다. 배치 결과는 참고용이며 실측이 필요합니다.'
const LOADING_STATUS = '불러오는 중…'
const CALIBRATE_STATUS = '치수를 아는 벽의 양 끝 두 점을 차례로 누르세요.'
const MEASURE_STATUS = '잴 두 점을 차례로 누르세요.'
const CALIBRATE_ERROR = '길이는 0보다 커야 하고 두 점은 달라야 합니다.'
const CALIBRATE_DONE =
  '축척을 맞췄습니다. "치수 재기"로 다른 벽을 재서 확인해 보세요.'
const SAVE_QUOTA_ERROR = '저장 공간이 부족합니다. 더 작은 평면도 이미지를 사용해 주세요.'
const SAVE_UNAVAILABLE_ERROR = '이 브라우저에서는 저장할 수 없습니다.'
const SAVE_SUCCESS = '저장했습니다.'
const EXPORT_EMPTY_ERROR = '먼저 평면도를 올려 주세요.'
const EXPORT_NO_STAGE_ERROR = '내보낼 화면이 없습니다.'
const EXPORT_FILENAME = 'baechi-haebom.png'

function saveErrorMessage(reason: 'quota' | 'unavailable'): string {
  return reason === 'quota' ? SAVE_QUOTA_ERROR : SAVE_UNAVAILABLE_ERROR
}

type Mode = 'edit' | 'calibrate' | 'measure'
type LengthUnit = 'cm' | 'mm'

function isPdfFile(file: File): boolean {
  return file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')
}

function App() {
  // 저장된 프로젝트가 있으면 그 상태로 시작한다(없으면 빈 프로젝트).
  const [state, dispatch] = useReducer(projectReducer, initialState, () => {
    const saved = loadProject()
    return saved === null ? initialState : { project: saved, selectedId: null }
  })
  const [mode, setMode] = useState<Mode>('edit')
  const [status, setStatus] = useState('')
  const [calibrationPoints, setCalibrationPoints] = useState<{ a: Point; b: Point } | null>(null)
  const [lengthValue, setLengthValue] = useState('')
  const [lengthUnit, setLengthUnit] = useState<LengthUnit>('mm')
  const stageRef = useRef<Konva.Stage | null>(null)
  // PNG 내보내기의 pixelRatio = 1 / view. 리렌더 없이 최신 배율만 참조한다.
  const viewRef = useRef(1)
  const floorplan = state.project.floorplan
  const pxPerCm = floorplan?.pxPerCm ?? null
  const canMeasure = pxPerCm !== null
  const addDisabled = floorplan === null || pxPerCm === null
  const selectedItem =
    state.project.items.find(item => item.id === state.selectedId) ?? null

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

  const handleSave = useCallback(() => {
    const result = saveProject(state.project)
    setStatus(result.ok ? SAVE_SUCCESS : saveErrorMessage(result.reason))
  }, [state.project])

  const handleExport = useCallback(() => {
    if (floorplan === null) {
      setStatus(EXPORT_EMPTY_ERROR)
      return
    }
    // 선택 강조선이 사라진 다음 프레임에 그려야 PNG에 선택 표시가 남지 않는다.
    dispatch({ type: 'select', id: null })
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        const stage = stageRef.current
        if (stage === null) {
          setStatus(EXPORT_NO_STAGE_ERROR)
          return
        }
        const view = viewRef.current
        const pixelRatio = view > 0 && Number.isFinite(view) ? Math.max(1, 1 / view) : 1
        const dataUrl = stage.toDataURL({ pixelRatio })
        const link = document.createElement('a')
        link.href = dataUrl
        link.download = EXPORT_FILENAME
        document.body.appendChild(link)
        link.click()
        link.remove()
      })
    })
  }, [floorplan])

  // 로딩 중 다른 파일을 고르면 마지막에 고른 파일만 반영한다.
  const uploadSeqRef = useRef(0)
  const handleFile = useCallback(async (file: File) => {
    const seq = ++uploadSeqRef.current
    setStatus(LOADING_STATUS)
    try {
      // pdf.js(약 1MB)는 PDF를 올릴 때만 불러온다.
      const loaded = isPdfFile(file)
        ? await (await import('./floorplan/pdfToImage')).pdfFileToDataUrl(file)
        : await imageFileToDataUrl(file)
      if (seq !== uploadSeqRef.current) return
      dispatch({
        type: 'setFloorplan',
        imageDataUrl: loaded.dataUrl,
        widthPx: loaded.widthPx,
        heightPx: loaded.heightPx,
      })
      // 새 평면도는 축척도 좌표 기준도 새로 시작한다.
      setMode('edit')
      setCalibrationPoints(null)
      setLengthValue('')
      setStatus('')
    } catch (error) {
      if (seq !== uploadSeqRef.current) return
      // 실패해도 기존 평면도는 그대로 두고 상태 문구만 바꾼다.
      setStatus(error instanceof Error ? error.message : '파일을 불러오지 못했습니다.')
    }
  }, [])

  // 새 가구는 평면도 중앙에 놓는다. 좌표·크기는 모두 cm로 저장한다.
  const handleAddItem = useCallback(
    (spec: { name: string; wCm: number; dCm: number }) => {
      if (floorplan === null || floorplan.pxPerCm === null) return
      const at = {
        xCm: pxToCm(floorplan.widthPx / 2, floorplan.pxPerCm),
        yCm: pxToCm(floorplan.heightPx / 2, floorplan.pxPerCm),
      }
      dispatch({ type: 'addItem', item: createItem(spec, at) })
    },
    [floorplan],
  )

  const handleCalibrate = useCallback(() => {
    if (floorplan === null) {
      setStatus('먼저 평면도를 올려 주세요.')
      return
    }
    setMode('calibrate')
    setCalibrationPoints(null)
    setLengthValue('')
    setStatus(CALIBRATE_STATUS)
  }, [floorplan])

  const handleMeasure = useCallback(() => {
    if (floorplan === null || floorplan.pxPerCm === null) return
    setMode('measure')
    setCalibrationPoints(null)
    setLengthValue('')
    setStatus(MEASURE_STATUS)
  }, [floorplan])

  const handleCancelMode = useCallback(() => {
    setMode('edit')
    setCalibrationPoints(null)
    setLengthValue('')
    setStatus('')
  }, [])

  // Esc로 모드에서 빠져나오고, 편집 모드에서는 선택 가구 단축키를 처리한다.
  // 입력 중에는 단축키를 가로채지 않는다.
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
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
  }, [mode, handleCancelMode, state.selectedId])

  const handleTwoPoints = useCallback(
    (a: Point, b: Point) => {
      if (mode === 'calibrate') {
        setCalibrationPoints({ a, b })
        setLengthValue('')
        return
      }
      if (mode !== 'measure' || floorplan === null || floorplan.pxPerCm === null) return
      const distancePx = Math.hypot(b.x - a.x, b.y - a.y)
      if (distancePx === 0) {
        setStatus('두 점이 같습니다. 다른 두 점을 눌러 주세요.')
        return
      }
      const cm = pxToCm(distancePx, floorplan.pxPerCm)
      setStatus(`측정 길이: ${cm.toFixed(1)}cm (${(cm * 10).toFixed(0)}mm)`)
      setMode('edit')
    },
    [mode, floorplan],
  )

  const handleApplyCalibration = useCallback(() => {
    if (calibrationPoints === null) return
    const raw = lengthValue.trim() === '' ? Number.NaN : Number(lengthValue)
    const lengthCm = lengthUnit === 'mm' ? raw / 10 : raw
    let nextPxPerCm: number
    try {
      nextPxPerCm = computePxPerCm(calibrationPoints.a, calibrationPoints.b, lengthCm)
    } catch (error) {
      if (error instanceof RangeError) {
        // 폼은 그대로 두고 다시 입력하게 한다.
        setStatus(CALIBRATE_ERROR)
        return
      }
      throw error
    }
    dispatch({ type: 'setScale', pxPerCm: nextPxPerCm })
    setCalibrationPoints(null)
    setLengthValue('')
    setMode('edit')
    setStatus(CALIBRATE_DONE)
  }, [calibrationPoints, lengthUnit, lengthValue])

  return (
    <div className="app">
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
      />
      {mode === 'calibrate' && calibrationPoints !== null && (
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
          <button type="submit">적용</button>
          <button type="button" onClick={handleCancelMode}>
            취소
          </button>
        </form>
      )}
      <div className="app-body">
        <FurniturePanel onAdd={handleAddItem} disabled={addDisabled} />
        <main className="app-canvas">
          <PlanCanvas
            state={state}
            dispatch={dispatch}
            mode={mode}
            onTwoPoints={handleTwoPoints}
            onViewChange={handleViewChange}
            stageRef={stageRef}
          />
          {selectedItem !== null && (
            <ItemToolbar
              item={selectedItem}
              onRotate={() => dispatch({ type: 'rotateItem', id: selectedItem.id })}
              onDuplicate={() => dispatch({ type: 'duplicateItem', id: selectedItem.id })}
              onDelete={() => dispatch({ type: 'deleteItem', id: selectedItem.id })}
            />
          )}
        </main>
      </div>
      <footer className="app-footer">{DISCLAIMER}</footer>
    </div>
  )
}

export default App
