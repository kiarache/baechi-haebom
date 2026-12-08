import type { ItemColor } from './types'

export type ItemColorStyle = {
  id: ItemColor
  label: string
  fill: string
  selectedFill: string
  stroke: string
  selectedStroke: string
  swatch: string
}

export const DEFAULT_ITEM_COLOR: ItemColor = 'purple'

export const ITEM_COLORS: readonly ItemColorStyle[] = [
  {
    id: 'purple',
    label: '보라',
    fill: 'rgba(124, 58, 237, 0.16)',
    selectedFill: 'rgba(124, 58, 237, 0.34)',
    stroke: '#7c3aed',
    selectedStroke: '#4c1d95',
    swatch: '#7c3aed',
  },
  {
    id: 'blue',
    label: '파랑',
    fill: 'rgba(37, 99, 235, 0.16)',
    selectedFill: 'rgba(37, 99, 235, 0.34)',
    stroke: '#2563eb',
    selectedStroke: '#1e3a8a',
    swatch: '#2563eb',
  },
  {
    id: 'green',
    label: '초록',
    fill: 'rgba(22, 163, 74, 0.16)',
    selectedFill: 'rgba(22, 163, 74, 0.34)',
    stroke: '#16a34a',
    selectedStroke: '#14532d',
    swatch: '#16a34a',
  },
  {
    id: 'orange',
    label: '주황',
    fill: 'rgba(234, 88, 12, 0.16)',
    selectedFill: 'rgba(234, 88, 12, 0.34)',
    stroke: '#ea580c',
    selectedStroke: '#7c2d12',
    swatch: '#ea580c',
  },
  {
    id: 'pink',
    label: '분홍',
    fill: 'rgba(219, 39, 119, 0.16)',
    selectedFill: 'rgba(219, 39, 119, 0.34)',
    stroke: '#db2777',
    selectedStroke: '#831843',
    swatch: '#db2777',
  },
  {
    id: 'gray',
    label: '회색',
    fill: 'rgba(71, 85, 105, 0.16)',
    selectedFill: 'rgba(71, 85, 105, 0.34)',
    stroke: '#475569',
    selectedStroke: '#1e293b',
    swatch: '#475569',
  },
]

export function isItemColor(value: unknown): value is ItemColor {
  return ITEM_COLORS.some(color => color.id === value)
}

export function resolveItemColor(color?: ItemColor): ItemColor {
  return color ?? DEFAULT_ITEM_COLOR
}

export function getItemColorStyle(color?: ItemColor): ItemColorStyle {
  const resolved = resolveItemColor(color)
  return ITEM_COLORS.find(style => style.id === resolved) ?? ITEM_COLORS[0]
}
