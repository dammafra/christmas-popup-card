import { a, config, useTransition } from '@react-spring/web'
import { useState } from 'react'

import { useDebug, useIsTouch, useVisualViewport } from '@hooks'
import { DirectionPhase, EditorPhase, useDirection, useEditor } from '@stores'
import { generateURL } from '@utils'

import { Button } from './Button'
import { CardARLink } from './CardARLink'

const transitionConfig = {
  from: { opacity: 0 },
  enter: { opacity: 1 },
  leave: { opacity: 0 },
  config: config.molasses,
}

const editorButtonClassName = 'max-md:w-24 max-md:min-w-0!'

export function UI() {
  const [arSlot, setARSlot] = useState<HTMLDivElement | null>(null)
  const debug = useDebug()
  const isTouch = useIsTouch()
  const { height: viewportHeight, offsetTop: viewportOffsetTop } = useVisualViewport()

  const phase = useDirection(s => s.phase)
  const setPhase = useDirection(s => s.setPhase)
  const open = useDirection(s => s.open)

  const editMode = useEditor(s => s.enabled)
  const setEditMode = useEditor(s => s.setEnabled)
  const editorPhase = useEditor(s => s.phase)
  const setEditorPhase = useEditor(s => s.setPhase)

  const dedication = useEditor(s => s.dedication)
  const message = useEditor(s => s.message)
  const isPreview = editorPhase >= EditorPhase.PREVIEW
  const isWriting = editMode && !isPreview
  const foldInstruction = `Double ${isTouch ? 'tap' : 'click'} to ${open ? 'fold' : 'unfold'}`

  const startActionTransition = useTransition(phase === DirectionPhase.DEDICATION, {
    ...transitionConfig,
    delay: phase === DirectionPhase.DEDICATION ? 1000 : 0,
  })
  const skipActionTransition = useTransition(
    phase >= DirectionPhase.OPENING && phase < DirectionPhase.END,
    transitionConfig,
  )
  const mainMenuTransition = useTransition(phase === DirectionPhase.END, transitionConfig)
  const footerTransition = useTransition(editMode, transitionConfig)
  const editButtonTransition = useTransition(isPreview, transitionConfig)

  const share = async () => {
    const url = await generateURL(dedication, message, debug)
    const toShare = { text: url }

    navigator.clipboard.writeText(url)

    if (navigator.canShare?.(toShare)) {
      await navigator.share(toShare)
    }
  }

  const editorAction = {
    [EditorPhase.DEDICATION]: {
      label: 'Next',
      action: () => setEditorPhase(EditorPhase.MESSAGE),
      disabled: !editMode || !dedication,
    },
    [EditorPhase.MESSAGE]: {
      label: 'Next',
      action: () => setEditorPhase(EditorPhase.PREVIEW),
      disabled: !editMode || !message,
    },
    [EditorPhase.PREVIEW]: {
      label: 'Share',
      action: () => {
        setEditorPhase(EditorPhase.SHARE)
        share()
      },
      disabled: !editMode,
    },
    [EditorPhase.SHARE]: { label: 'URL Copied', action: share, disabled: !editMode },
  }[editorPhase]

  return (
    <div
      className="pointer-events-none fixed left-0 z-20 w-full font-satisfy text-lg text-white select-none"
      style={{
        height: viewportHeight,
        top: viewportOffsetTop,
      }}
    >
      {phase >= DirectionPhase.DEDICATION && <CardARLink target={editMode ? null : arSlot} />}

      {startActionTransition(
        (spring, show) =>
          show && (
            <Button
              className="absolute! bottom-4 left-1/2 w-26 -translate-x-1/2 text-2xl"
              style={spring}
              onClick={() => setPhase(DirectionPhase.OPENING)}
            >
              Unfold
            </Button>
          ),
      )}

      {skipActionTransition(
        (spring, show) =>
          show && (
            <Button
              className="absolute! bottom-4 left-1/2 w-26 -translate-x-1/2 text-2xl"
              style={spring}
              onClick={() => setPhase(DirectionPhase.END)}
            >
              Skip
            </Button>
          ),
      )}

      {mainMenuTransition(
        (spring, show) =>
          show && (
            <a.div className="absolute inset-4" style={spring}>
              {footerTransition((spring, editing) =>
                editing ? (
                  <a.div className="editor-footer absolute inset-x-0 bottom-0" style={spring}>
                    <Button
                      className="justify-self-start [grid-area:cancel]"
                      onClick={() => setEditMode(false)}
                      disabled={!editMode}
                    >
                      Cancel
                    </Button>

                    {editMode && (
                      <div className="text-center leading-tight [grid-area:instructions]">
                        {isWriting ? (
                          <>
                            <p className="tracking-tighter">Special characters may be replaced</p>
                            <p className="tracking-tighter">Do not share personal information</p>
                          </>
                        ) : (
                          <p>Review the content and share once ready</p>
                        )}
                      </div>
                    )}

                    <div className="flex max-w-full gap-2 justify-self-end [grid-area:actions]">
                      {editButtonTransition(
                        (spring, preview) =>
                          preview && (
                            <Button
                              className={editorButtonClassName}
                              onClick={() => setEditorPhase(EditorPhase.DEDICATION)}
                              disabled={!editMode || !isPreview}
                              style={spring}
                            >
                              Edit
                            </Button>
                          ),
                      )}

                      <Button
                        className={editorButtonClassName}
                        onClick={editorAction.action}
                        disabled={editorAction.disabled}
                      >
                        {editorAction.label}
                      </Button>
                    </div>
                  </a.div>
                ) : (
                  <a.div
                    className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-2"
                    inert={editMode}
                    style={spring}
                  >
                    <div className="flex flex-col gap-2">
                      <p>
                        Made with ♥︎ by{' '}
                        <a
                          className="pointer-events-auto cursor-pointer underline hover:bg-white/20"
                          target="_blank"
                          href="https://dammafra.dev"
                        >
                          dammafra
                        </a>
                      </p>
                      <Button href="https://www.buymeacoffee.com/dammafra" target="_blank">
                        <img src="./bmc.png" alt="" className="h-6" />
                        Buy me a coffee
                      </Button>
                    </div>
                    <div className="flex flex-col gap-2">
                      <div ref={setARSlot} className="contents" />
                      <Button onClick={() => setEditMode(true)} disabled={editMode}>
                        Share
                      </Button>
                    </div>
                  </a.div>
                ),
              )}

              {!isWriting && (
                <div>
                  <p>{foldInstruction}</p>
                  <p>{isTouch ? 'Rotate with one finger' : 'Left click and drag to rotate'}</p>
                  <p>{isTouch ? 'Move with two fingers' : 'Right click and drag to move'}</p>
                  <p>{isTouch ? 'Pinch to zoom' : 'Scroll to zoom'}</p>
                </div>
              )}
            </a.div>
          ),
      )}
    </div>
  )
}
