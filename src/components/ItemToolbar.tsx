import { footprintCm } from '../model/items'
import type { Item } from '../model/types'

export type ItemToolbarProps = {
  item: Item
  onRotate: () => void
  onDuplicate: () => void
  onDelete: () => void
}

export function ItemToolbar({ item, onRotate, onDuplicate, onDelete }: ItemToolbarProps) {
  const { w, d } = footprintCm(item)
  return (
    <div className="item-toolbar" role="toolbar" aria-label={`${item.name} 편집`}>
      <span className="item-toolbar-name">{item.name}</span>
      <span className="item-toolbar-footprint">{`점유 ${w}×${d}cm`}</span>
      <button type="button" onClick={onRotate}>
        회전 90°
      </button>
      <button type="button" onClick={onDuplicate}>
        복제
      </button>
      <button type="button" onClick={onDelete}>
        삭제
      </button>
    </div>
  )
}
