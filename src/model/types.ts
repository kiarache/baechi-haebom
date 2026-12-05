export type Point = { x: number; y: number }

export type Rotation = 0 | 90 | 180 | 270

export type Item = {
  id: string
  name: string
  wCm: number
  dCm: number
  xCm: number
  yCm: number
  rotation: Rotation
}

export type Floorplan = {
  imageDataUrl: string
  widthPx: number
  heightPx: number
  pxPerCm: number | null
}

export type Project = {
  version: 1
  floorplan: Floorplan | null
  items: Item[]
}
