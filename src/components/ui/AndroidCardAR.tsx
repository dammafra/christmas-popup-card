import { a, useTransition } from '@react-spring/web'
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

import type { ReceivedCardText } from '@utils'

import type { CardARStage, PreparedCardAR, renderCardAR } from '../ar/card-ar-session'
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

export function AndroidCardAR({
  cardText,
  target,
}: {
  cardText: ReceivedCardText
  target: HTMLElement | null
}) {
  const [prepared, setPrepared] = useState<{ card: PreparedCardAR; render: typeof renderCardAR }>()
  const [stage, setStage] = useState<'loading' | CardARStage>()
  const overlay = useRef<HTMLDivElement>(null)
  const activeRun = useRef<ARRun>(null)
  const launchTransition = useTransition(Boolean(prepared), fadeTransition)
  const statusTransition = useTransition(stage ? [stage] : [], fadeTransition)
  const exitTransition = useTransition(Boolean(stage), fadeTransition)

  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    let asset: PreparedCardAR | undefined

    async function prepare() {
      if (!(await navigator.xr?.isSessionSupported('immersive-ar')) || signal.aborted) return
      const { prepareCardAR, renderCardAR } = await import('../ar/card-ar-session')
      const card = await prepareCardAR(cardText, signal)
      if (signal.aborted) {
        card.dispose()
        return
      }
      asset = card
      setPrepared({ card, render: renderCardAR })
    }

    void prepare().catch(error => {
      if (!signal.aborted) console.error('Unable to prepare WebXR', error)
    })

    const root = overlay.current
    const preventSelect = (event: Event) => event.preventDefault()
    root?.addEventListener('beforexrselect', preventSelect)

    return () => {
      controller.abort()
      root?.removeEventListener('beforexrselect', preventSelect)
      const run = activeRun.current
      activeRun.current = null
      if (run) {
        void endRun(run)
          .catch(() => undefined)
          .finally(() => asset?.dispose())
      } else {
        asset?.dispose()
      }
    }
  }, [cardText])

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
      {target &&
        createPortal(
          launchTransition(
            (spring, ready) =>
              ready && (
                <Button
                  onClick={startAR}
                  disabled={Boolean(stage)}
                  inert={!prepared}
                  style={spring}
                >
                  AR
                </Button>
              ),
          ),
          target,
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
