import type { Calibration, Item, Project } from '../model/types'
import { duplicateItem, flipDoorHinge, newId, rotateItem, updateItem } from '../model/items'
import type { ItemUpdatePatch } from '../model/items'
import {
  MAX_LAYOUTS,
  cloneItemsWithNewIds,
  duplicateLayoutName,
  getProjectLayouts,
  nextLayoutName,
  sanitizeLayoutName,
} from '../model/layouts'

export const MAX_HISTORY = 50

export type State = {
  project: Project
  selectedId: string | null
  past: Project[]
  future: Project[]
}

export type Action =
  | { type: 'setFloorplan'; imageDataUrl: string; widthPx: number; heightPx: number }
  | { type: 'setScale'; pxPerCm: number; calibration: Calibration }
  | { type: 'addItem'; item: Item }
  | { type: 'moveItem'; id: string; xCm: number; yCm: number }
  | { type: 'rotateItem'; id: string }
  | { type: 'duplicateItem'; id: string }
  | { type: 'deleteItem'; id: string }
  | { type: 'updateItem'; id: string; patch: ItemUpdatePatch }
  | { type: 'flipDoorHinge'; id: string }
  | { type: 'addLayout' }
  | { type: 'duplicateLayout' }
  | { type: 'switchLayout'; id: string }
  | { type: 'renameLayout'; id: string; name: string }
  | { type: 'deleteLayout'; id: string }
  | { type: 'undo' }
  | { type: 'redo' }
  | { type: 'select'; id: string | null }
  | { type: 'load'; project: Project }

export const initialState: State = {
  project: { version: 1, floorplan: null, items: [] },
  selectedId: null,
  past: [],
  future: [],
}

// 활성 배치안이 있으면 project.items와 그 배치안의 items를 항상 함께 갱신한다.
function withItems(project: Project, items: Item[]): Project {
  if (project.layouts === undefined) return { ...project, items }
  const { activeLayoutId } = getProjectLayouts(project)
  return {
    ...project,
    items,
    layouts: project.layouts.map(layout =>
      layout.id === activeLayoutId ? { ...layout, items } : layout,
    ),
  }
}

function commit(state: State, nextProject: Project, selectedId: string | null): State {
  return {
    project: nextProject,
    selectedId,
    past: [...state.past, state.project].slice(-MAX_HISTORY),
    future: [],
  }
}

function resolveSelectedId(project: Project, selectedId: string | null): string | null {
  if (selectedId === null) return null
  return project.items.some(item => item.id === selectedId) ? selectedId : null
}

function updateItemById(state: State, id: string, patch: ItemUpdatePatch): State {
  const current = state.project.items.find(item => item.id === id)
  if (current === undefined) return state
  const updated = updateItem(current, patch)
  if (updated === current) return state
  const items = state.project.items.map(item => (item.id === id ? updated : item))
  return commit(state, withItems(state.project, items), state.selectedId)
}

export function projectReducer(state: State, action: Action): State {
  switch (action.type) {
    case 'setFloorplan':
      return {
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
        selectedId: null,
        past: [],
        future: [],
      }
    case 'setScale':
      if (state.project.floorplan === null) return state
      return commit(
        state,
        {
          ...state.project,
          floorplan: {
            ...state.project.floorplan,
            pxPerCm: action.pxPerCm,
            calibration: action.calibration,
          },
        },
        state.selectedId,
      )
    case 'addItem':
      return commit(
        state,
        withItems(state.project, [...state.project.items, action.item]),
        action.item.id,
      )
    case 'moveItem': {
      const current = state.project.items.find(item => item.id === action.id)
      if (current === undefined) return state
      if (current.xCm === action.xCm && current.yCm === action.yCm) return state
      const items = state.project.items.map(item =>
        item.id === action.id ? { ...item, xCm: action.xCm, yCm: action.yCm } : item,
      )
      return commit(state, withItems(state.project, items), state.selectedId)
    }
    case 'rotateItem': {
      const current = state.project.items.find(item => item.id === action.id)
      if (current === undefined) return state
      const items = state.project.items.map(item =>
        item.id === action.id ? rotateItem(item) : item,
      )
      return commit(state, withItems(state.project, items), state.selectedId)
    }
    case 'duplicateItem': {
      const source = state.project.items.find(item => item.id === action.id)
      if (source === undefined) return state
      const copy = duplicateItem(source)
      return commit(
        state,
        withItems(state.project, [...state.project.items, copy]),
        copy.id,
      )
    }
    case 'deleteItem': {
      const items = state.project.items.filter(item => item.id !== action.id)
      if (items.length === state.project.items.length) return state
      return commit(state, withItems(state.project, items), null)
    }
    case 'updateItem':
      return updateItemById(state, action.id, action.patch)
    case 'flipDoorHinge': {
      const current = state.project.items.find(item => item.id === action.id)
      if (current === undefined) return state
      const flipped = flipDoorHinge(current)
      if (flipped === current) return state
      const items = state.project.items.map(item =>
        item.id === action.id ? flipped : item,
      )
      return commit(state, withItems(state.project, items), state.selectedId)
    }
    case 'addLayout': {
      const { layouts } = getProjectLayouts(state.project)
      if (layouts.length >= MAX_LAYOUTS) return state
      const layout = { id: newId(), name: nextLayoutName(layouts), items: [] }
      return commit(
        state,
        {
          ...state.project,
          layouts: [...layouts, layout],
          activeLayoutId: layout.id,
          items: [],
        },
        null,
      )
    }
    case 'duplicateLayout': {
      const { layouts, activeLayoutId } = getProjectLayouts(state.project)
      if (layouts.length >= MAX_LAYOUTS) return state
      const source = layouts.find(layout => layout.id === activeLayoutId) ?? layouts[0]
      const copy = {
        id: newId(),
        name: duplicateLayoutName(source.name, layouts),
        items: cloneItemsWithNewIds(source.items),
      }
      return commit(
        state,
        {
          ...state.project,
          layouts: [...layouts, copy],
          activeLayoutId: copy.id,
          items: copy.items,
        },
        null,
      )
    }
    case 'switchLayout': {
      const { layouts, activeLayoutId } = getProjectLayouts(state.project)
      if (action.id === activeLayoutId) return state
      const target = layouts.find(layout => layout.id === action.id)
      if (target === undefined) return state
      return {
        ...state,
        project: {
          ...state.project,
          layouts: state.project.layouts === undefined ? undefined : layouts,
          activeLayoutId: target.id,
          items: target.items,
        },
        selectedId: null,
      }
    }
    case 'renameLayout': {
      const name = sanitizeLayoutName(action.name)
      if (name === null) return state
      const { layouts, activeLayoutId } = getProjectLayouts(state.project)
      const target = layouts.find(layout => layout.id === action.id)
      if (target === undefined || target.name === name) return state
      const nextLayouts = layouts.map(layout =>
        layout.id === action.id ? { ...layout, name } : layout,
      )
      return commit(
        state,
        { ...state.project, layouts: nextLayouts, activeLayoutId },
        state.selectedId,
      )
    }
    case 'deleteLayout': {
      const { layouts, activeLayoutId } = getProjectLayouts(state.project)
      if (layouts.length <= 1) return state
      const index = layouts.findIndex(layout => layout.id === action.id)
      if (index < 0) return state
      const nextLayouts = layouts.filter(layout => layout.id !== action.id)
      const nextActive =
        action.id === activeLayoutId
          ? nextLayouts[Math.max(0, index - 1)]
          : nextLayouts.find(layout => layout.id === activeLayoutId) ?? nextLayouts[0]
      return commit(
        state,
        {
          ...state.project,
          layouts: nextLayouts,
          activeLayoutId: nextActive.id,
          items: nextActive.items,
        },
        null,
      )
    }
    case 'undo': {
      if (state.past.length === 0) return state
      const previous = state.past[state.past.length - 1]
      return {
        project: previous,
        selectedId: resolveSelectedId(previous, state.selectedId),
        past: state.past.slice(0, -1),
        future: [state.project, ...state.future].slice(0, MAX_HISTORY),
      }
    }
    case 'redo': {
      if (state.future.length === 0) return state
      const next = state.future[0]
      return {
        project: next,
        selectedId: resolveSelectedId(next, state.selectedId),
        past: [...state.past, state.project].slice(-MAX_HISTORY),
        future: state.future.slice(1),
      }
    }
    case 'select':
      return { ...state, selectedId: action.id }
    case 'load':
      return { project: action.project, selectedId: null, past: [], future: [] }
  }
}
