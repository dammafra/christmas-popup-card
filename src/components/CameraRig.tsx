import { CameraControls, type CameraControlsImpl } from '@react-three/drei'
import { useThree } from '@react-three/fiber'
import { useEffect, useLayoutEffect, useRef } from 'react'
import { Box3, MathUtils, Vector3 } from 'three'

import { useDebug } from '@hooks'
import { DirectionPhase, EditorPhase, useDirection, useEditor } from '@stores'

export function CameraRig() {
  const debug = useDebug()
  const debugRef = useRef(debug)
  const controlsRef = useRef<CameraControlsImpl>(null)
  const viewport = useThree(s => s.viewport)

  const phase = useDirection(s => s.phase)
  const setPhase = useDirection(s => s.setPhase)
  const setOpen = useDirection(s => s.setOpen)

  const editMode = useEditor(s => s.enabled)
  const editorPhase = useEditor(s => s.phase)
  const activePhase = editMode ? editorPhase : phase

  useLayoutEffect(() => {
    debugRef.current = debug
  }, [debug])

  useEffect(() => {
    const controls = controlsRef.current
    if (!controls) return

    const focusDedication = editMode
      ? activePhase === EditorPhase.DEDICATION
      : activePhase === DirectionPhase.LOADING || activePhase === DirectionPhase.DEDICATION
    const focusMessage = editMode
      ? activePhase === EditorPhase.MESSAGE
      : activePhase === DirectionPhase.OPENING
    const showOverview = editMode
      ? activePhase === EditorPhase.PREVIEW || activePhase === EditorPhase.SHARE
      : activePhase === DirectionPhase.END
    if (!focusDedication && !focusMessage && !showOverview) return

    let cancelled = false
    let timeout: number | undefined
    const portrait = viewport.aspect < 1

    controls.smoothTime = editMode ? 1 : 2
    controls.minDistance = Number.EPSILON
    controls.maxDistance = Infinity
    controls.setBoundary(undefined)
    controls.enabled = debugRef.current
    controls.normalizeRotations()

    if (focusDedication) {
      setOpen(false)
      controls.moveTo(0, 0, 0, true)
      controls.rotatePolarTo(MathUtils.degToRad(1), true)
      controls.rotateAzimuthTo(0, true)
      controls.dollyTo(portrait ? 4.5 : 2, true)
    } else if (focusMessage) {
      timeout = window.setTimeout(() => setOpen(true), editMode ? 0 : 2500)
      controls.dollyTo(8, true)
      controls.moveTo(0, 1, 0, true)
      controls.rotatePolarTo(MathUtils.degToRad(editMode ? 1 : 60), true)

      controls.rotateAzimuthTo(MathUtils.degToRad(editMode ? 0 : -360), true).then(() => {
        if (cancelled) return

        if (!editMode) setPhase(DirectionPhase.MESSAGE)

        controls.smoothTime = 1
        controls.normalizeRotations()
        controls.rotatePolarTo(MathUtils.degToRad(1), true)
        controls.rotateAzimuthTo(0, true)
        controls.moveTo(-2.5, 2.5, 0, true)
        controls.dollyTo(4, true)
      })
    } else {
      setOpen(true)
      controls.smoothTime = 1
      controls.dollyTo(portrait ? 10 : 8, true)
      controls.moveTo(0, portrait ? 0.5 : 1, 0, true)
      controls.rotatePolarTo(MathUtils.degToRad(60), true)

      controls.rotateAzimuthTo(MathUtils.degToRad(20), true).then(() => {
        if (cancelled) return

        controls.smoothTime = 0.25
        controls.minDistance = 2
        controls.maxDistance = 15
        controls.setBoundary(new Box3(new Vector3(-3, 0, -3), new Vector3(3, 1, 0)))
        controls.enabled = true
      })
    }

    return () => {
      cancelled = true
      clearTimeout(timeout)
    }
  }, [activePhase, editMode, viewport, setOpen, setPhase])

  return (
    <CameraControls
      ref={controlsRef}
      makeDefault
      enabled={debug}
      maxPolarAngle={MathUtils.degToRad(90)}
    />
  )
}
