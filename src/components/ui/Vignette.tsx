import clsx from 'clsx'

import { DirectionPhase, useDirection } from '@stores'

import './Vignette.css'

export function Vignette() {
  const phase = useDirection(s => s.phase)
  const stage =
    phase === DirectionPhase.LOADING
      ? 'loading'
      : phase === DirectionPhase.DEDICATION
        ? 'dedication'
        : 'open'

  return (
    <div
      className={clsx(
        'scene-vignette pointer-events-none fixed inset-0 z-10',
        '[--vignette-feather:24vmin] [--vignette-target-radius:21vmin]',
        'transition-[--vignette-radius] duration-[1.8s] ease-[cubic-bezier(0.45,0,0.2,1)]',
        'data-[stage=dedication]:[--vignette-target-radius:46vmin]',
        'data-[stage=open]:[--vignette-target-radius:75vmax]',
        'data-[stage=open]:duration-[2.4s] data-[stage=open]:ease-[cubic-bezier(0.45,0,0.55,1)]',
        'motion-reduce:transition-none',
      )}
      data-stage={stage}
      aria-hidden="true"
    />
  )
}
