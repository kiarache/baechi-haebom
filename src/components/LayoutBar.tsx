import { useState } from 'react'
import type { FormEvent } from 'react'
import {
  MAX_LAYOUT_NAME_LENGTH,
  MAX_LAYOUTS,
  sanitizeLayoutName,
} from '../model/layouts'
import type { LayoutVariant } from '../model/types'

export type LayoutBarProps = {
  layouts: readonly LayoutVariant[]
  activeLayoutId: string
  disabled?: boolean
  onSelect: (id: string) => void
  onAdd: () => void
  onDuplicate: () => void
  onRename: (id: string, name: string) => void
  onDelete: (id: string) => void
}

export function LayoutBar({
  layouts,
  activeLayoutId,
  disabled = false,
  onSelect,
  onAdd,
  onDuplicate,
  onRename,
  onDelete,
}: LayoutBarProps) {
  const [renaming, setRenaming] = useState(false)
  const [nameDraft, setNameDraft] = useState('')
  const activeLayout = layouts.find(layout => layout.id === activeLayoutId) ?? layouts[0]
  const atMax = layouts.length >= MAX_LAYOUTS
  const onlyOne = layouts.length <= 1

  const startRename = () => {
    setNameDraft(activeLayout.name)
    setRenaming(true)
  }

  const closeRename = () => {
    setRenaming(false)
    setNameDraft('')
  }

  const handleRename = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const name = sanitizeLayoutName(nameDraft)
    if (name === null) return
    onRename(activeLayout.id, name)
    closeRename()
  }

  return (
    <div className="layout-bar">
      <div className="layout-tabs" role="tablist" aria-label="배치안 목록">
        {layouts.map(layout => (
          <button
            key={layout.id}
            type="button"
            role="tab"
            className="layout-tab"
            aria-selected={layout.id === activeLayoutId}
            disabled={disabled}
            onClick={() => {
              closeRename()
              onSelect(layout.id)
            }}
          >
            {layout.name}
          </button>
        ))}
      </div>
      <div className="layout-actions">
        <button type="button" onClick={onAdd} disabled={disabled || atMax}>
          + 추가
        </button>
        <button type="button" onClick={onDuplicate} disabled={disabled || atMax}>
          복제
        </button>
        <button type="button" onClick={startRename} disabled={disabled}>
          이름 변경
        </button>
        <button
          type="button"
          onClick={() => onDelete(activeLayout.id)}
          disabled={disabled || onlyOne}
        >
          삭제
        </button>
      </div>
      {renaming && !disabled && (
        <form className="layout-rename-form" onSubmit={handleRename}>
          <input
            type="text"
            aria-label="배치안 이름"
            maxLength={MAX_LAYOUT_NAME_LENGTH}
            value={nameDraft}
            onChange={event => setNameDraft(event.target.value)}
            onKeyDown={event => {
              if (event.key === 'Escape') {
                event.preventDefault()
                closeRename()
              }
            }}
            autoFocus
          />
          <button type="submit">저장</button>
          <button type="button" onClick={closeRename}>
            취소
          </button>
        </form>
      )}
    </div>
  )
}
