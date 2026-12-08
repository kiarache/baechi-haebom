import { useState } from 'react'
import type { FormEvent } from 'react'
import { isValidSize } from '../model/items'
import { DOOR_PRESETS, FURNITURE_PRESETS } from '../model/presets'
import type { DoorHinge } from '../model/types'

export type FurniturePanelProps = {
  onAdd: (spec: { name: string; wCm: number; dCm: number }) => void
  disabled: boolean
  onAddDoor?: (spec: { name: string; wCm: number; hinge: DoorHinge }) => void
}

const INVALID_SIZE_MESSAGE = '1~1000cm 사이로 입력해 주세요.'
const DISABLED_MESSAGE = '먼저 축척을 맞춰 주세요.'
const DEFAULT_NAME = '가구'
const SHEET_BODY_ID = 'furniture-panel-body'

export function FurniturePanel({ onAdd, disabled, onAddDoor }: FurniturePanelProps) {
  // 모바일(<768px)에서는 하단 접이식 시트로 쓴다. 데스크톱에서는 CSS가 이 상태를 무시한다.
  const [open, setOpen] = useState(false)
  const [name, setName] = useState('')
  const [width, setWidth] = useState('')
  const [depth, setDepth] = useState('')
  const [error, setError] = useState('')

  // 가구를 실제로 추가했을 때만 시트를 접는다(비활성 상태의 클릭은 무시).
  const addItem = (spec: { name: string; wCm: number; dCm: number }) => {
    onAdd(spec)
    setOpen(false)
  }

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (disabled) return
    // 빈 칸은 0이 아니라 '값 없음'으로 다뤄 크기 검사에서 거부되게 한다.
    const wCm = width.trim() === '' ? Number.NaN : Number(width)
    const dCm = depth.trim() === '' ? Number.NaN : Number(depth)
    if (!isValidSize(wCm, dCm)) {
      setError(INVALID_SIZE_MESSAGE)
      return
    }
    setError('')
    const trimmedName = name.trim()
    addItem({ name: trimmedName === '' ? DEFAULT_NAME : trimmedName, wCm, dCm })
    setName('')
    setWidth('')
    setDepth('')
  }

  return (
    <aside className={`furniture-panel${open ? ' is-open' : ''}`} aria-label="가구 추가">
      <button
        type="button"
        className="furniture-sheet-toggle"
        aria-expanded={open}
        aria-controls={SHEET_BODY_ID}
        onClick={() => setOpen(previous => !previous)}
      >
        <span>가구 추가</span>
        <span className="furniture-sheet-toggle-icon" aria-hidden="true">
          {open ? '▼' : '▲'}
        </span>
      </button>
      <div className="furniture-panel-body" id={SHEET_BODY_ID}>
        <h2 className="furniture-panel-title">가구 추가</h2>
        {disabled && (
          <p className="furniture-panel-notice" role="status">
            {DISABLED_MESSAGE}
          </p>
        )}
        <div className="furniture-presets">
          {FURNITURE_PRESETS.map(preset => (
            <button
              key={preset.key}
              type="button"
              className="furniture-preset"
              disabled={disabled}
              onClick={() => addItem({ name: preset.name, wCm: preset.wCm, dCm: preset.dCm })}
            >
              {`${preset.name} ${preset.wCm}×${preset.dCm}cm`}
            </button>
          ))}
        </div>
        {onAddDoor !== undefined && (
          <div className="furniture-doors">
            <h3 className="furniture-form-title">문 열림</h3>
            <div className="furniture-presets">
              {DOOR_PRESETS.map(preset => (
                <button
                  key={preset.key}
                  type="button"
                  className="furniture-preset"
                  disabled={disabled}
                  onClick={() => {
                    onAddDoor({ name: preset.name, wCm: preset.wCm, hinge: preset.hinge })
                    setOpen(false)
                  }}
                >
                  {`${preset.name} ${preset.wCm}cm`}
                </button>
              ))}
            </div>
          </div>
        )}
        <form className="furniture-form" onSubmit={handleSubmit} noValidate>
          <h3 className="furniture-form-title">직접 입력</h3>
          <label className="furniture-field">
            <span>이름</span>
            <input
              type="text"
              value={name}
              placeholder={DEFAULT_NAME}
              disabled={disabled}
              onChange={event => setName(event.target.value)}
            />
          </label>
          <div className="furniture-size-fields">
            <label className="furniture-field">
              <span>가로cm</span>
              <input
                type="number"
                inputMode="decimal"
                min="1"
                max="1000"
                step="any"
                value={width}
                disabled={disabled}
                onChange={event => setWidth(event.target.value)}
              />
            </label>
            <label className="furniture-field">
              <span>세로cm</span>
              <input
                type="number"
                inputMode="decimal"
                min="1"
                max="1000"
                step="any"
                value={depth}
                disabled={disabled}
                onChange={event => setDepth(event.target.value)}
              />
            </label>
          </div>
          {error !== '' && (
            <p className="furniture-form-error" role="alert">
              {error}
            </p>
          )}
          <button type="submit" className="furniture-form-submit" disabled={disabled}>
            추가
          </button>
        </form>
      </div>
    </aside>
  )
}
