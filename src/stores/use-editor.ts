import { create } from 'zustand'

import { receivedCardVariant, type CardVariant } from '../utils/card-variant'

function sanitize(string: string) {
  return string
    .replace(/[àáèéìíòóùú]/gi, char => char.normalize('NFD')[0] + "'")
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .normalize('NFC')
    .replace(/[^\p{ASCII}]/gu, '')
}

export const EditorPhase = {
  DEDICATION: 1,
  MESSAGE: 2,
  PREVIEW: 3,
  SHARE: 4,
} as const

export type EditorPhase = (typeof EditorPhase)[keyof typeof EditorPhase]

type EditorStore = {
  enabled: boolean
  session: number
  setEnabled: (enabled: boolean) => void

  phase: EditorPhase
  setPhase: (phase: EditorPhase) => void

  card: CardVariant

  dedication: string
  setDedication: (dedication: string) => void

  message: string
  setMessage: (message: string) => void
}

export const useEditor = create<EditorStore>()(set => ({
  enabled: false,
  session: 0,
  setEnabled: enabled => {
    set(state => ({
      enabled,
      session: enabled ? state.session + 1 : state.session,
      phase: EditorPhase.DEDICATION,
      dedication: '',
      message: '',
    }))
  },

  phase: EditorPhase.DEDICATION,
  setPhase: phase => set({ phase }),

  card: receivedCardVariant,

  dedication: '',
  setDedication: dedication => set({ dedication: sanitize(dedication) }),

  message: '',
  setMessage: message => set({ message: sanitize(message) }),
}))
