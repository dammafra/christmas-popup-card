import { a, useTransition } from '@react-spring/web'
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

import { usePrepared } from '@hooks'
import { currentCardText, receivedCardVariant } from '@utils'

import type { CardARStage } from '../ar/card-ar-session'
import { Button } from './Button'
import { fadeTransition } from './fade-transition'

const statusText = {
  loading: 'Loading the card…',
  placing: 'Aim at a flat surface and tap to place the card',
  placed: 'Tap the card to open or close it',
}

interface ARRun {
  controller: AbortController
  session?: XRSession
  ending?: Promise<void>
}

function endRun(run: ARRun) {
  const { session, controller } = run
  if (!session) {
    controller.abort()
    return Promise.resolve()
  }

  run.ending ??= Promise.resolve()
    .then(() => session.end())
    .finally(() => controller.abort())
  return run.ending
}

async function prepareWebXR(signal: AbortSignal) {
  if (!(await navigator.xr?.isSessionSupported('immersive-ar'))) return
  const { prepareCardAR, renderCardAR } = await import('../ar/card-ar-session')
  return {
    card: await prepareCardAR(receivedCardVariant, currentCardText, signal),
    render: renderCardAR,
  }
}

const preventSelect = (event: Event) => event.preventDefault()

export function AndroidCardAR() {
  const [stage, setStage] = useState<'loading' | CardARStage>()
  const overlay = useRef<HTMLDivElement>(null)
  const activeRun = useRef<ARRun>(null)
  const [prepared, setPrepared] = usePrepared(prepareWebXR, ({ card }) => {
    const run = activeRun.current
    activeRun.current = null
    if (!run) return card.dispose()
    void endRun(run)
      .catch(() => undefined)
      .finally(card.dispose)
  })
  const launchTransition = useTransition(Boolean(prepared), fadeTransition)
  const statusTransition = useTransition(stage ? [stage] : [], fadeTransition)
  const exitTransition = useTransition(Boolean(stage), fadeTransition)

  useEffect(() => {
    const root = overlay.current
    root?.addEventListener('beforexrselect', preventSelect)
    return () => root?.removeEventListener('beforexrselect', preventSelect)
  }, [])

  function finishRun(run: ARRun) {
    if (activeRun.current !== run) return
    activeRun.current = null
    setStage(undefined)
  }

  async function startAR() {
    const xr = navigator.xr
    const root = overlay.current
    if (!xr || !root || !prepared || activeRun.current) return

    const controller = new AbortController()
    const run: ARRun = { controller }
    activeRun.current = run
    setStage('loading')

    try {
      const session = await xr.requestSession('immersive-ar', {
        requiredFeatures: ['hit-test', 'dom-overlay'],
        domOverlay: { root },
      })

      if (controller.signal.aborted) {
        await session.end()
        finishRun(run)
        return
      }

      run.session = session
      session.addEventListener(
        'end',
        () => {
          // Let Three handle the end event before disposing the renderer.
          queueMicrotask(() => {
            controller.abort()
            finishRun(run)
          })
        },
        { once: true },
      )

      await prepared.render(session, controller.signal, prepared.card, setStage)
    } catch {
      if (activeRun.current !== run) return
      const failed = !controller.signal.aborted && !run.ending
      await endRun(run).catch(() => undefined)
      finishRun(run)
      if (failed) {
        window.alert('Something went wrong in AR.')
        setPrepared(undefined)
      }
    }
  }

  function exitAR() {
    const run = activeRun.current
    if (!run) return
    void endRun(run).catch(() => finishRun(run))
  }

  return (
    <>
      {launchTransition(
        (spring, ready) =>
          ready && (
            <Button onClick={startAR} disabled={Boolean(stage)} inert={!prepared} style={spring}>
              AR
            </Button>
          ),
      )}
      {createPortal(
        <div
          ref={overlay}
          className="pointer-events-none fixed inset-0 z-30 font-satisfy text-lg text-white select-none"
        >
          {statusTransition((spring, status) => (
            <a.p
              role="status"
              aria-hidden={status !== stage}
              className="absolute inset-x-4 bottom-8 mx-auto w-fit rounded bg-black/70 px-4 py-2 text-center"
              style={spring}
            >
              {statusText[status]}
            </a.p>
          ))}
          {exitTransition(
            (spring, show) =>
              show && (
                <Button
                  className="absolute! top-4 right-4 rounded bg-black/70"
                  onClick={exitAR}
                  inert={!stage}
                  style={spring}
                >
                  Exit AR
                </Button>
              ),
          )}
        </div>,
        document.body,
      )}
    </>
  )
}
