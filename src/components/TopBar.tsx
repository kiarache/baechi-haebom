import type { ChangeEvent } from 'react'

export type TopBarProps = {
  onFile: (f: File) => void
  onCalibrate: () => void
  onMeasure: () => void
  canMeasure: boolean
  onCancel: () => void
  canCancel: boolean
  onSave: () => void
  onExport: () => void
  status: string
  magnet: boolean
  onMagnetChange: (on: boolean) => void
  canInstall?: boolean
  onInstall?: () => void
  canUndo?: boolean
  canRedo?: boolean
  onUndo?: () => void
  onRedo?: () => void
  showClearance?: boolean
  onShowClearanceChange?: (on: boolean) => void
}

export function TopBar({
  onFile,
  onCalibrate,
  onMeasure,
  canMeasure,
  onCancel,
  canCancel,
  onSave,
  onExport,
  status,
  magnet,
  onMagnetChange,
  canInstall = false,
  onInstall,
  canUndo = false,
  canRedo = false,
  onUndo,
  onRedo,
  showClearance = true,
  onShowClearanceChange,
}: TopBarProps) {
  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (file !== undefined) onFile(file)
    // 같은 파일을 다시 골라도 change가 발생하도록 input을 비운다.
    event.target.value = ''
  }

  return (
    <header className="top-bar">
      <h1 className="top-bar-title">배치해봄</h1>
      {onUndo !== undefined && (
        <button type="button" onClick={onUndo} disabled={!canUndo}>
          실행 취소
        </button>
      )}
      {onRedo !== undefined && (
        <button type="button" onClick={onRedo} disabled={!canRedo}>
          다시 실행
        </button>
      )}
      <label className="top-bar-upload">
        <span>평면도 올리기</span>
        <input
          type="file"
          accept="image/png,image/jpeg,image/webp,application/pdf"
          onChange={handleFileChange}
        />
      </label>
      <button type="button" onClick={onCalibrate}>
        축척 맞추기
      </button>
      {canMeasure && (
        <button type="button" onClick={onMeasure}>
          치수 재기
        </button>
      )}
      <label className="top-bar-magnet">
        <input
          type="checkbox"
          checked={magnet}
          onChange={event => onMagnetChange(event.target.checked)}
        />
        <span>눈금 자석</span>
      </label>
      {onShowClearanceChange !== undefined && (
        <label className="top-bar-magnet">
          <input
            type="checkbox"
            checked={showClearance}
            onChange={event => onShowClearanceChange(event.target.checked)}
          />
          <span>여유 공간</span>
        </label>
      )}
      {canCancel && (
        <button type="button" onClick={onCancel}>
          취소
        </button>
      )}
      <button type="button" onClick={onSave}>
        저장
      </button>
      <button type="button" onClick={onExport}>
        PNG 내보내기
      </button>
      {canInstall && onInstall !== undefined && (
        <button type="button" onClick={onInstall}>
          앱 설치
        </button>
      )}
      <span className="top-bar-export-hint">
        iPhone에서 이미지가 새 탭으로 열리면 길게 눌러 저장하세요.
      </span>
      <span className="top-bar-status" role="status">
        {status}
      </span>
    </header>
  )
}
