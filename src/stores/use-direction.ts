import { create } from 'zustand'

export const DirectionPhase = {
  LOADING: 1,
  DEDICATION: 2,
  OPENING: 3,
  MESSAGE: 4,
  END: 5,
} as const

export type DirectionPhase = (typeof DirectionPhase)[keyof typeof DirectionPhase]

type DirectionStore = {
  phase: DirectionPhase
  setPhase: (phase: DirectionPhase) => void

  open: boolean
  setOpen: (open: boolean) => void
}

export const useDirection = create<DirectionStore>()(set => ({
  phase: DirectionPhase.LOADING,
  setPhase: phase => set(() => ({ phase })),

  open: false,
  setOpen: open => set(() => ({ open })),
}))
