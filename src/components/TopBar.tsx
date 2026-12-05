import type { ChangeEvent } from 'react'

export type TopBarProps = {
  onFile: (f: File) => void
  onCalibrate: () => void
  onSave: () => void
  onExport: () => void
  status: string
}

export function TopBar({ onFile, onCalibrate, onSave, onExport, status }: TopBarProps) {
  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (file !== undefined) onFile(file)
    // 같은 파일을 다시 골라도 change가 발생하도록 input을 비운다.
    event.target.value = ''
  }

  return (
    <header className="top-bar">
      <h1 className="top-bar-title">배치해봄</h1>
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
      <button type="button" onClick={onSave}>
        저장
      </button>
      <button type="button" onClick={onExport}>
        PNG 내보내기
      </button>
      <span className="top-bar-status" role="status">
        {status}
      </span>
    </header>
  )
}
