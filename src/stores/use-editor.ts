import { create } from 'zustand'

function sanitize(string: string) {
  return string
    .replaceAll(/à|á/g, "a'")
    .replaceAll(/è|é/g, "e'")
    .replaceAll(/ì|í/g, "i'")
    .replaceAll(/ò|ó/g, "o'")
    .replaceAll(/ù|ú/g, "u'")
    .replaceAll(/À|Á/g, "A'")
    .replaceAll(/È|É/g, "E'")
    .replaceAll(/Ì|Í/g, "I'")
    .replaceAll(/Ò|Ó/g, "O'")
    .replaceAll(/Ù|Ú/g, "U'")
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
  setPhase: (focus: EditorPhase) => void

  dedication: string
  setDedication: (dedication: string) => void

  message: string
  setMessage: (dedication: string) => void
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
  setPhase: phase => set(() => ({ phase })),

  dedication: '',
  setDedication: dedication => set(() => ({ dedication: sanitize(dedication) })),

  message: '',
  setMessage: message => set(() => ({ message: sanitize(message) })),
}))
