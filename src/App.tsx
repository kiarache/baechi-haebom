import { useCallback, useReducer, useRef, useState } from 'react'
import type Konva from 'konva'
import './App.css'
import { PlanCanvas } from './components/PlanCanvas'
import { TopBar } from './components/TopBar'
import { imageFileToDataUrl } from './floorplan/loadImage'
import { pdfFileToDataUrl } from './floorplan/pdfToImage'
import { initialState, projectReducer } from './state/projectReducer'

const DISCLAIMER = 'LH와 무관한 비공식 서비스입니다. 배치 결과는 참고용이며 실측이 필요합니다.'
const LOADING_STATUS = '불러오는 중…'

type Mode = 'edit' | 'calibrate' | 'measure'

function isPdfFile(file: File): boolean {
  return file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')
}

function App() {
  const [state, dispatch] = useReducer(projectReducer, initialState)
  const [mode] = useState<Mode>('edit')
  const [status, setStatus] = useState('')
  const stageRef = useRef<Konva.Stage | null>(null)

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
      setStatus('')
    } catch (error) {
      // 실패해도 기존 평면도는 그대로 두고 상태 문구만 바꾼다.
      setStatus(error instanceof Error ? error.message : '파일을 불러오지 못했습니다.')
    }
  }, [])

  // Task 9·11에서 연결할 자리. 이번 Task에서는 버튼만 렌더한다.
  const handlePlaceholder = useCallback(() => {}, [])

  return (
    <div className="app">
      <TopBar
        onFile={handleFile}
        onCalibrate={handlePlaceholder}
        onSave={handlePlaceholder}
        onExport={handlePlaceholder}
        status={status}
      />
      <main className="app-canvas">
        <PlanCanvas state={state} dispatch={dispatch} mode={mode} stageRef={stageRef} />
      </main>
      <footer className="app-footer">{DISCLAIMER}</footer>
    </div>
  )
}

export default App
