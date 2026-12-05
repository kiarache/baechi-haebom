import type { Calibration, Item, Project } from '../model/types'
import { duplicateItem, rotateItem } from '../model/items'

export type State = { project: Project; selectedId: string | null }

export type Action =
  | { type: 'setFloorplan'; imageDataUrl: string; widthPx: number; heightPx: number }
  | { type: 'setScale'; pxPerCm: number; calibration: Calibration }
  | { type: 'addItem'; item: Item }
  | { type: 'moveItem'; id: string; xCm: number; yCm: number }
  | { type: 'rotateItem'; id: string }
  | { type: 'duplicateItem'; id: string }
  | { type: 'deleteItem'; id: string }
  | { type: 'select'; id: string | null }
  | { type: 'load'; project: Project }

export const initialState: State = {
  project: { version: 1, floorplan: null, items: [] },
  selectedId: null,
}

export function projectReducer(state: State, action: Action): State {
  switch (action.type) {
    case 'setFloorplan':
      return {
        selectedId: null,
        project: {
          ...state.project,
          floorplan: {
            imageDataUrl: action.imageDataUrl,
            widthPx: action.widthPx,
            heightPx: action.heightPx,
            pxPerCm: null,
            calibration: null,
          },
        },
      }
    case 'setScale':
      if (state.project.floorplan === null) return state
      return {
        ...state,
        project: {
          ...state.project,
          floorplan: {
            ...state.project.floorplan,
            pxPerCm: action.pxPerCm,
            calibration: action.calibration,
          },
        },
      }
    case 'addItem':
      return {
        project: { ...state.project, items: [...state.project.items, action.item] },
        selectedId: action.item.id,
      }
    case 'moveItem': {
      if (!state.project.items.some(item => item.id === action.id)) return state
      return {
        ...state,
        project: {
          ...state.project,
          items: state.project.items.map(item =>
            item.id === action.id ? { ...item, xCm: action.xCm, yCm: action.yCm } : item,
          ),
        },
      }
    }
    case 'rotateItem': {
      if (!state.project.items.some(item => item.id === action.id)) return state
      return {
        ...state,
        project: {
          ...state.project,
          items: state.project.items.map(item =>
            item.id === action.id ? rotateItem(item) : item,
          ),
        },
      }
    }
    case 'duplicateItem': {
      const source = state.project.items.find(item => item.id === action.id)
      if (source === undefined) return state
      const copy = duplicateItem(source)
      return {
        project: { ...state.project, items: [...state.project.items, copy] },
        selectedId: copy.id,
      }
    }
    case 'deleteItem': {
      const items = state.project.items.filter(item => item.id !== action.id)
      if (items.length === state.project.items.length) return state
      return { ...state, project: { ...state.project, items }, selectedId: null }
    }
    case 'select':
      return { ...state, selectedId: action.id }
    case 'load':
      return { project: action.project, selectedId: null }
  }
}
