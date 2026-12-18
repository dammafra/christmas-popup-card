import { a, useTransition } from '@react-spring/web'
import { useState } from 'react'

import { useDebug, useIsTouch, useVisualViewport } from '@hooks'
import { DirectionPhase, EditorPhase, useDirection, useEditor } from '@stores'
import { generateURL } from '@utils'

import { Button } from './Button'
import { CardARLink } from './CardARLink'
import { fadeTransition } from './fade-transition'

const editorButtonClassName = 'max-md:w-24 max-md:min-w-0!'

function EditorInstructions({ preview }: { preview: boolean }) {
  const transition = useTransition(preview, {
    ...fadeTransition,
    initial: fadeTransition.enter,
  })

  return (
    <div className="grid text-center leading-tight [grid-area:instructions]">
      {transition((spring, reviewing) => (
        <a.div
          className="col-start-1 row-start-1"
          style={spring}
          aria-hidden={reviewing !== preview}
        >
          {reviewing ? (
            <p>Review the content and share once ready</p>
          ) : (
            <>
              <p className="tracking-tighter">Special characters may be replaced</p>
              <p className="tracking-tighter">Do not share personal information</p>
            </>
          )}
        </a.div>
      ))}
    </div>
  )
}

function EditButton({ preview, onClick }: { preview: boolean; onClick: () => void }) {
  const transition = useTransition(preview, {
    ...fadeTransition,
    initial: fadeTransition.enter,
  })

  return transition(
    (spring, show) =>
      show && (
        <Button className={editorButtonClassName} onClick={onClick} inert={!preview} style={spring}>
          Edit
        </Button>
      ),
  )
}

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

  const showStartAction = phase === DirectionPhase.DEDICATION
  // const showSkipAction = phase >= DirectionPhase.OPENING && phase < DirectionPhase.END
  const showMainMenu = phase === DirectionPhase.END

  const startActionTransition = useTransition(showStartAction, {
    ...fadeTransition,
    delay: showStartAction ? 3000 : 0,
  })
  // const skipActionTransition = useTransition(showSkipAction, fadeTransition)
  const mainMenuTransition = useTransition(showMainMenu, fadeTransition)
  const controlsTransition = useTransition(!isWriting, fadeTransition)

  const share = async () => {
    const url = await generateURL(dedication, message, debug)
    const toShare = { text: url }

    navigator.clipboard.writeText(url).catch(console.error)

    if (navigator.canShare?.(toShare)) {
      await navigator.share(toShare).catch(console.error)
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

  const footerTransition = useTransition(
    { editing: editMode, preview: isPreview, action: editorAction },
    { ...fadeTransition, keys: item => String(item.editing) },
  )

  return (
    <div
      className="pointer-events-none fixed left-0 z-20 w-full font-satisfy text-lg text-white select-none"
      style={{
        height: viewportHeight,
        top: viewportOffsetTop,
      }}
    >
      {phase >= DirectionPhase.DEDICATION && <CardARLink target={arSlot} />}

      {startActionTransition(
        (spring, show) =>
          show && (
            <a.button
              type="button"
              className="group pointer-events-auto absolute inset-0 flex cursor-pointer items-end justify-center px-4 pb-6 focus-visible:outline-none"
              style={{
                ...spring,
                visibility: spring.opacity.to(opacity => (opacity > 0 ? 'visible' : 'hidden')),
              }}
              inert={!showStartAction}
              onClick={() => setPhase(DirectionPhase.OPENING)}
            >
              <span className="rounded-sm px-2 text-2xl text-shadow-md group-focus-visible:outline-2 group-focus-visible:outline-offset-4 motion-safe:animate-pulse">
                {isTouch ? 'Tap to continue' : 'Click to continue'}
              </span>
            </a.button>
          ),
      )}

      {/* {skipActionTransition(
        (spring, show) =>
          show && (
            <Button
              className="absolute! bottom-4 left-1/2 w-26 -translate-x-1/2 text-2xl"
              style={spring}
              inert={!showSkipAction}
              onClick={() => setPhase(DirectionPhase.END)}
            >
              Skip
            </Button>
          ),
      )} */}

      {mainMenuTransition(
        (spring, show) =>
          show && (
            <a.div className="absolute inset-4" style={spring} inert={!showMainMenu}>
              {footerTransition((spring, { editing, preview, action }) =>
                editing ? (
                  <a.div
                    className="absolute inset-x-0 bottom-0 grid grid-cols-[auto_minmax(0,1fr)] items-center gap-2 [grid-template-areas:'instructions_instructions'_'cancel_actions'] [@media(min-aspect-ratio:1/1)]:grid-cols-3 [@media(min-aspect-ratio:1/1)]:[grid-template-areas:'cancel_instructions_actions']"
                    style={spring}
                    inert={!editMode}
                  >
                    <Button
                      className="justify-self-start [grid-area:cancel]"
                      onClick={() => setEditMode(false)}
                    >
                      Cancel
                    </Button>

                    <EditorInstructions preview={preview} />

                    <div className="flex max-w-full gap-2 justify-self-end [grid-area:actions]">
                      <EditButton
                        preview={preview}
                        onClick={() => setEditorPhase(EditorPhase.DEDICATION)}
                      />

                      <Button
                        className={editorButtonClassName}
                        onClick={action.action}
                        disabled={action.disabled}
                      >
                        {action.label}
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
                          href="https://linktr.ee/dammafra"
                        >
                          dammafra
                        </a>
                      </p>
                      {/* <Button href="https://www.buymeacoffee.com/dammafra" target="_blank">
                        <img src="./bmc.png" alt="" className="h-6" />
                        Buy me a coffee
                      </Button> */}
                    </div>
                    <div className="flex flex-col gap-2">
                      <div ref={setARSlot} className="contents" />
                      <Button onClick={() => setEditMode(true)}>Share</Button>
                    </div>
                  </a.div>
                ),
              )}

              {controlsTransition(
                (spring, show) =>
                  show && (
                    <a.div style={spring} aria-hidden={isWriting}>
                      <p>{foldInstruction}</p>
                      <p>{isTouch ? 'Rotate with one finger' : 'Left click and drag to rotate'}</p>
                      <p>{isTouch ? 'Move with two fingers' : 'Right click and drag to move'}</p>
                      <p>{isTouch ? 'Pinch to zoom' : 'Scroll to zoom'}</p>
                    </a.div>
                  ),
              )}
            </a.div>
          ),
      )}
    </div>
  )
}
