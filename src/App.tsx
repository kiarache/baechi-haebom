import { useCallback, useEffect, useReducer, useRef, useState } from 'react'
import type Konva from 'konva'
import './App.css'
import { FurniturePanel } from './components/FurniturePanel'
import { ItemToolbar } from './components/ItemToolbar'
import { PlanCanvas } from './components/PlanCanvas'
import { TopBar } from './components/TopBar'
import { imageFileToDataUrl } from './floorplan/loadImage'
import { pdfFileToDataUrl } from './floorplan/pdfToImage'
import { createItem } from './model/items'
import { computePxPerCm, pxToCm } from './model/scale'
import type { Point } from './model/types'
import { initialState, projectReducer } from './state/projectReducer'

const DISCLAIMER = 'LH와 무관한 비공식 서비스입니다. 배치 결과는 참고용이며 실측이 필요합니다.'
const LOADING_STATUS = '불러오는 중…'
const CALIBRATE_STATUS = '치수를 아는 벽의 양 끝 두 점을 차례로 누르세요.'
const MEASURE_STATUS = '잴 두 점을 차례로 누르세요.'
const CALIBRATE_ERROR = '길이는 0보다 커야 하고 두 점은 달라야 합니다.'
const CALIBRATE_DONE =
  '축척을 맞췄습니다. "치수 재기"로 다른 벽을 재서 확인해 보세요.'

type Mode = 'edit' | 'calibrate' | 'measure'
type LengthUnit = 'cm' | 'mm'

function isPdfFile(file: File): boolean {
  return file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')
}

function App() {
  const [state, dispatch] = useReducer(projectReducer, initialState)
  const [mode, setMode] = useState<Mode>('edit')
  const [status, setStatus] = useState('')
  const [calibrationPoints, setCalibrationPoints] = useState<{ a: Point; b: Point } | null>(null)
  const [lengthValue, setLengthValue] = useState('')
  const [lengthUnit, setLengthUnit] = useState<LengthUnit>('mm')
  const stageRef = useRef<Konva.Stage | null>(null)
  const floorplan = state.project.floorplan
  const pxPerCm = floorplan?.pxPerCm ?? null
  const canMeasure = pxPerCm !== null
  const addDisabled = floorplan === null || pxPerCm === null
  const selectedItem =
    state.project.items.find(item => item.id === state.selectedId) ?? null

  const handleFile = useCallback(async (file: File) => {
    setStatus(LOADING_STATUS)
    try {
      const loaded = isPdfFile(file)
        ? await pdfFileToDataUrl(file)
        : await imageFileToDataUrl(file)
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
      // 실패해도 기존 평면도는 그대로 두고 상태 문구만 바꾼다.
      setStatus(error instanceof Error ? error.message : '파일을 불러오지 못했습니다.')
    }
  }, [])

  // Task 11에서 저장·내보내기를 연결할 자리. 이번 Task에서는 버튼만 렌더한다.
  const handlePlaceholder = useCallback(() => {}, [])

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
        onSave={handlePlaceholder}
        onExport={handlePlaceholder}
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
