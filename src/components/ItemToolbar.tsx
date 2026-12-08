import { useState } from 'react'
import type { FormEvent } from 'react'
import { ITEM_COLORS, resolveItemColor } from '../model/colors'
import { footprintCm, isValidSize } from '../model/items'
import type { ItemUpdatePatch } from '../model/items'
import type { Item, ItemColor } from '../model/types'

const INVALID_SIZE_MESSAGE = '1~1000cm 사이로 입력해 주세요.'

export type ItemToolbarProps = {
  item: Item
  onRotate: () => void
  onDuplicate: () => void
  onDelete: () => void
  onUpdate?: (patch: ItemUpdatePatch) => void
}

export function ItemToolbar({
  item,
  onRotate,
  onDuplicate,
  onDelete,
  onUpdate,
}: ItemToolbarProps) {
  const { w, d } = footprintCm(item)
  const [editing, setEditing] = useState(false)
  const [name, setName] = useState('')
  const [width, setWidth] = useState('')
  const [depth, setDepth] = useState('')
  const [draftColor, setDraftColor] = useState<ItemColor>('purple')
  const [error, setError] = useState('')

  const openEditor = () => {
    setName(item.name)
    setWidth(String(item.wCm))
    setDepth(String(item.dCm))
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
    const dCm = depth.trim() === '' ? Number.NaN : Number(depth)
    if (!isValidSize(wCm, dCm)) {
      setError(INVALID_SIZE_MESSAGE)
      return
    }
    const trimmed = name.trim()
    onUpdate({
      name: trimmed === '' ? '가구' : trimmed,
      wCm,
      dCm,
      color: draftColor,
    })
    closeEditor()
  }

  return (
    <div className="item-toolbar" role="toolbar" aria-label={`${item.name} 편집`}>
      <div className="item-toolbar-row">
        <span className="item-toolbar-name">{item.name}</span>
        <span className="item-toolbar-footprint">{`점유 ${w}×${d}cm`}</span>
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
          </div>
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
