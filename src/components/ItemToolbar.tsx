import { useState } from 'react'
import type { FormEvent } from 'react'
import { ITEM_COLORS, resolveItemColor } from '../model/colors'
import {
  CLEARANCE_PRESETS,
  footprintCm,
  isValidClearance,
  isValidSize,
  resolveClearanceCm,
  resolveDoorHinge,
  resolveItemKind,
} from '../model/items'
import type { ItemUpdatePatch } from '../model/items'
import type { Item, ItemColor } from '../model/types'

const INVALID_SIZE_MESSAGE = '1~1000cm 사이로 입력해 주세요.'
const INVALID_CLEARANCE_MESSAGE = '여유 공간은 0~200cm 사이로 입력해 주세요.'

export type ItemToolbarProps = {
  item: Item
  onRotate: () => void
  onDuplicate: () => void
  onDelete: () => void
  onUpdate?: (patch: ItemUpdatePatch) => void
  onFlipHinge?: () => void
}

export function ItemToolbar({
  item,
  onRotate,
  onDuplicate,
  onDelete,
  onUpdate,
  onFlipHinge,
}: ItemToolbarProps) {
  const { w, d } = footprintCm(item)
  const isDoor = resolveItemKind(item) === 'door'
  const hinge = resolveDoorHinge(item)
  const clearance = resolveClearanceCm(item)
  const [editing, setEditing] = useState(false)
  const [name, setName] = useState('')
  const [width, setWidth] = useState('')
  const [depth, setDepth] = useState('')
  const [clearanceDraft, setClearanceDraft] = useState('')
  const [draftColor, setDraftColor] = useState<ItemColor>('purple')
  const [error, setError] = useState('')

  const openEditor = () => {
    setName(item.name)
    setWidth(String(item.wCm))
    setDepth(String(item.dCm))
    setClearanceDraft(String(clearance))
    setDraftColor(resolveItemColor(item.color))
    setError('')
    setEditing(true)
  }

  const closeEditor = () => {
    setEditing(false)
    setError('')
  }

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (onUpdate === undefined) return
    const wCm = width.trim() === '' ? Number.NaN : Number(width)
    const trimmed = name.trim()
    const nextName = trimmed === '' ? '가구' : trimmed

    if (isDoor) {
      if (!isValidSize(wCm, wCm)) {
        setError(INVALID_SIZE_MESSAGE)
        return
      }
      onUpdate({ name: nextName, wCm, dCm: wCm, color: draftColor, hinge })
      closeEditor()
      return
    }

    const dCm = depth.trim() === '' ? Number.NaN : Number(depth)
    if (!isValidSize(wCm, dCm)) {
      setError(INVALID_SIZE_MESSAGE)
      return
    }
    const clearanceCm = clearanceDraft.trim() === '' ? 0 : Number(clearanceDraft)
    if (!isValidClearance(clearanceCm)) {
      setError(INVALID_CLEARANCE_MESSAGE)
      return
    }
    const patch: ItemUpdatePatch = { name: nextName, wCm, dCm, color: draftColor }
    // 기존에 여유 공간이 없던 0은 필드를 보내지 않아 불필요한 변경을 만들지 않는다.
    if (clearanceCm !== 0 || item.clearanceCm !== undefined) patch.clearanceCm = clearanceCm
    onUpdate(patch)
    closeEditor()
  }

  return (
    <div className="item-toolbar" role="toolbar" aria-label={`${item.name} 편집`}>
      <div className="item-toolbar-row">
        <span className="item-toolbar-name">{item.name}</span>
        {isDoor ? (
          <span className="item-toolbar-footprint">{`문 폭 ${item.wCm}cm (${hinge === 'left' ? '좌경첩' : '우경첩'})`}</span>
        ) : (
          <span className="item-toolbar-footprint">
            {`점유 ${w}×${d}cm`}
            {clearance > 0 ? ` · 여유 +${clearance}cm` : ''}
          </span>
        )}
        {isDoor && onFlipHinge !== undefined && (
          <button type="button" onClick={onFlipHinge}>
            좌/우 반전
          </button>
        )}
        {onUpdate !== undefined && (
          <button type="button" onClick={editing ? closeEditor : openEditor}>
            수정
          </button>
        )}
        <button type="button" onClick={onRotate}>
          회전 90°
        </button>
        <button type="button" onClick={onDuplicate}>
          복제
        </button>
        <button type="button" className="item-toolbar-delete" onClick={onDelete}>
          삭제
        </button>
      </div>
      {editing && (
        <form className="item-toolbar-edit" onSubmit={handleSubmit} noValidate>
          <div className="item-toolbar-edit-fields">
            <label className="item-toolbar-field">
              <span>이름</span>
              <input
                type="text"
                value={name}
                aria-label="가구 이름"
                onChange={event => setName(event.target.value)}
              />
            </label>
            {isDoor ? (
              <label className="item-toolbar-field">
                <span>문 폭cm</span>
                <input
                  type="number"
                  inputMode="decimal"
                  min="1"
                  max="1000"
                  step="any"
                  value={width}
                  aria-label="문 폭cm"
                  onChange={event => setWidth(event.target.value)}
                />
              </label>
            ) : (
              <>
                <label className="item-toolbar-field">
                  <span>가로cm</span>
                  <input
                    type="number"
                    inputMode="decimal"
                    min="1"
                    max="1000"
                    step="any"
                    value={width}
                    aria-label="가구 가로cm"
                    onChange={event => setWidth(event.target.value)}
                  />
                </label>
                <label className="item-toolbar-field">
                  <span>세로cm</span>
                  <input
                    type="number"
                    inputMode="decimal"
                    min="1"
                    max="1000"
                    step="any"
                    value={depth}
                    aria-label="가구 세로cm"
                    onChange={event => setDepth(event.target.value)}
                  />
                </label>
                <label className="item-toolbar-field">
                  <span>앞쪽 여유cm</span>
                  <input
                    type="number"
                    inputMode="decimal"
                    min="0"
                    max="200"
                    step="any"
                    value={clearanceDraft}
                    aria-label="앞쪽 여유cm"
                    onChange={event => setClearanceDraft(event.target.value)}
                  />
                </label>
              </>
            )}
          </div>
          {!isDoor && (
            <div className="clearance-presets" role="group" aria-label="여유 공간 빠른 선택">
              {CLEARANCE_PRESETS.map(cm => (
                <button
                  key={cm}
                  type="button"
                  aria-pressed={Number(clearanceDraft === '' ? 0 : clearanceDraft) === cm}
                  onClick={() => setClearanceDraft(String(cm))}
                >
                  {cm === 0 ? '없음' : `${cm}cm`}
                </button>
              ))}
            </div>
          )}
          <div className="color-swatches" role="group" aria-label="가구 색상">
            {ITEM_COLORS.map(color => (
              <button
                key={color.id}
                type="button"
                className="color-swatch"
                aria-label={color.label}
                aria-pressed={draftColor === color.id}
                onClick={() => setDraftColor(color.id)}
              >
                <span className="color-swatch-dot" style={{ backgroundColor: color.swatch }} />
              </button>
            ))}
          </div>
          {error !== '' && (
            <p className="item-toolbar-edit-error" role="alert">
              {error}
            </p>
          )}
          <div className="item-toolbar-edit-actions">
            <button type="submit">적용</button>
            <button type="button" onClick={closeEditor}>
              취소
            </button>
          </div>
        </form>
      )}
    </div>
  )
}
