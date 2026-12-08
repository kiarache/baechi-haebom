import type { DoorHinge } from './types'

export type Preset = { key: string; name: string; wCm: number; dCm: number }

export const FURNITURE_PRESETS: Preset[] = [
  { key: 'single-bed', name: '싱글 침대', wCm: 100, dCm: 200 },
  { key: 'queen-bed', name: '퀸 침대', wCm: 150, dCm: 200 },
  { key: 'desk', name: '책상', wCm: 120, dCm: 60 },
  { key: 'fridge-2door', name: '양문형 냉장고', wCm: 90, dCm: 90 },
  { key: 'washer', name: '세탁기', wCm: 60, dCm: 65 },
]

export type DoorPreset = { key: string; name: string; wCm: number; hinge: DoorHinge }

export const DOOR_PRESETS: DoorPreset[] = [
  { key: 'room-door', name: '방문 열림', wCm: 80, hinge: 'left' },
  { key: 'entry-door', name: '현관문 열림', wCm: 90, hinge: 'left' },
]
