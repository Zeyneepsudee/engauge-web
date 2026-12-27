import { useCallback, useReducer } from 'react'

const MAX_STEPS = 100
const MERGE_WINDOW_MS = 800

export interface History<T> {
  past: T[]
  present: T
  future: T[]
  lastTag: string | null
  lastTime: number
}

export type HistoryAction<T> =
  | { type: 'commit'; change: (present: T) => T; tag: string | null; time: number }
  | { type: 'undo' }
  | { type: 'redo' }

export function historyReducer<T>(state: History<T>, action: HistoryAction<T>): History<T> {
  if (action.type === 'undo') {
    if (state.past.length === 0) return state
    return {
      past: state.past.slice(0, -1),
      present: state.past[state.past.length - 1],
      future: [state.present, ...state.future],
      lastTag: null,
      lastTime: 0,
    }
  }

  if (action.type === 'redo') {
    if (state.future.length === 0) return state
    return {
      past: [...state.past, state.present],
      present: state.future[0],
      future: state.future.slice(1),
      lastTag: null,
      lastTime: 0,
    }
  }

  const next = action.change(state.present)
  if (next === state.present) return state

  // Sürükleme gibi art arda gelen aynı etiketli değişiklikler tek geri alma adımı sayılır
  const isSameStep =
    action.tag !== null && action.tag === state.lastTag && action.time - state.lastTime < MERGE_WINDOW_MS
  return {
    past: isSameStep ? state.past : [...state.past, state.present].slice(-MAX_STEPS),
    present: next,
    future: [],
    lastTag: action.tag,
    lastTime: action.time,
  }
}

// Geri al / yinele destekli state
export function useHistory<T>(createInitial: () => T) {
  const [state, dispatch] = useReducer(historyReducer<T>, null, () => ({
    past: [],
    present: createInitial(),
    future: [],
    lastTag: null,
    lastTime: 0,
  }))

  const commit = useCallback((change: (present: T) => T, tag: string | null = null) => {
    dispatch({ type: 'commit', change, tag, time: Date.now() })
  }, [])
  const undo = useCallback(() => dispatch({ type: 'undo' }), [])
  const redo = useCallback(() => dispatch({ type: 'redo' }), [])

  return {
    present: state.present,
    canUndo: state.past.length > 0,
    canRedo: state.future.length > 0,
    commit,
    undo,
    redo,
  }
}
