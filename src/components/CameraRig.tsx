import { CameraControls, type CameraControlsImpl } from '@react-three/drei'
import { useThree } from '@react-three/fiber'
import { useEffect, useLayoutEffect, useRef, useState, type ComponentProps } from 'react'
import { Box3, MathUtils, Vector3 } from 'three'

import { useDebug } from '@hooks'
import { DirectionPhase, EditorPhase, useDirection, useEditor } from '@stores'

import { IdleOrbit } from './IdleOrbit'

type Shot = 'dedication' | 'message' | 'overview'

const directionShots: Partial<Record<DirectionPhase, Shot>> = {
  [DirectionPhase.LOADING]: 'dedication',
  [DirectionPhase.DEDICATION]: 'dedication',
  [DirectionPhase.OPENING]: 'message',
  [DirectionPhase.END]: 'overview',
}

const editorShots: Record<EditorPhase, Shot> = {
  [EditorPhase.DEDICATION]: 'dedication',
  [EditorPhase.MESSAGE]: 'message',
  [EditorPhase.PREVIEW]: 'overview',
  [EditorPhase.SHARE]: 'overview',
}

const overviewAzimuth = MathUtils.degToRad(20)
const overviewPolar = MathUtils.degToRad(60)
const overviewBoundary = new Box3(new Vector3(-3, 0, -3), new Vector3(3, 1, 0))

export function CameraRig() {
  const debug = useDebug()
  const debugRef = useRef(debug)
  const controlsRef = useRef<CameraControlsImpl>(null)
  const portrait = useThree(s => s.viewport.aspect < 1)
  const [idleOrbit, setIdleOrbit] = useState<ComponentProps<typeof IdleOrbit> | null>(null)

  const phase = useDirection(s => s.phase)
  const setPhase = useDirection(s => s.setPhase)
  const setOpen = useDirection(s => s.setOpen)

  const editMode = useEditor(s => s.enabled)
  const editorPhase = useEditor(s => s.phase)
  const shot = editMode ? editorShots[editorPhase] : directionShots[phase]

  useLayoutEffect(() => {
    debugRef.current = debug
  }, [debug])

  useEffect(() => {
    const controls = controlsRef.current
    if (!controls || !shot) return

    let cancelled = false
    let timeout: number | undefined

    controls.smoothTime = editMode ? 1 : 2
    controls.minDistance = Number.EPSILON
    controls.maxDistance = Infinity
    controls.setBoundary(undefined)
    controls.enabled = debugRef.current
    controls.normalizeRotations()

    if (shot === 'dedication') {
      setOpen(false)
      controls.moveTo(0, 0, 0, true)
      controls.rotatePolarTo(MathUtils.degToRad(1), true)
      controls.rotateAzimuthTo(0, true)
      controls.dollyTo(portrait ? 4.5 : 2, true)
    } else if (shot === 'message') {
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
      const distance = portrait ? 10 : 8
      const targetY = portrait ? 0.5 : 1
      setOpen(true)
      controls.smoothTime = 1
      controls.dollyTo(distance, true)
      controls.moveTo(0, targetY, 0, true)
      controls.zoomTo(1, true)

      controls.rotateTo(overviewAzimuth, overviewPolar, true).then(() => {
        if (cancelled) return

        controls.smoothTime = 0.25
        controls.minDistance = 2
        controls.maxDistance = 15
        controls.setBoundary(overviewBoundary)
        controls.enabled = true
        setIdleOrbit({ target: [0, targetY, 0], distance, polar: overviewPolar })
      })
    }

    return () => {
      cancelled = true
      clearTimeout(timeout)
      setIdleOrbit(null)
    }
  }, [shot, editMode, portrait, setOpen, setPhase])

  return (
    <>
      <CameraControls
        ref={controlsRef}
        makeDefault
        enabled={debug}
        maxPolarAngle={MathUtils.degToRad(90)}
      />
      {idleOrbit && <IdleOrbit {...idleOrbit} />}
    </>
  )
}
