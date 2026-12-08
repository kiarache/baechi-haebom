export type Point = { x: number; y: number }

export type Rotation = 0 | 90 | 180 | 270

export type ItemColor = 'purple' | 'blue' | 'green' | 'orange' | 'pink' | 'gray'

export type ItemKind = 'furniture' | 'door'

export type DoorHinge = 'left' | 'right'

export type Item = {
  id: string
  name: string
  wCm: number
  dCm: number
  xCm: number
  yCm: number
  rotation: Rotation
  color?: ItemColor
  kind?: ItemKind
  clearanceCm?: number
  hinge?: DoorHinge
}

export type Calibration = { a: Point; b: Point; lengthCm: number }

export type Floorplan = {
  imageDataUrl: string
  widthPx: number
  heightPx: number
  pxPerCm: number | null
  calibration: Calibration | null
}

export type LayoutVariant = {
  id: string
  name: string
  items: Item[]
}

export type Project = {
  version: 1
  floorplan: Floorplan | null
  items: Item[]
  layouts?: LayoutVariant[]
  activeLayoutId?: string
}
