import type { ThreeEvent } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import { Box3, Ray, Sphere, Vector3, type Object3D } from 'three'

import { useDirection } from '@stores'

const doubleTapInterval = 300
const doubleTapDistance = 24
const clickMoveTolerance = 10

function toggleCard() {
  const { open, setOpen } = useDirection.getState()
  setOpen(!open)
}

export function CardFoldTarget({ card }: { card: Object3D }) {
  const inputType = useRef('')
  const previousTap = useRef<{ x: number; y: number; time: number } | null>(null)
  const raycast = useMemo<Object3D['raycast']>(() => {
    const box = new Box3()
    const sphere = new Sphere()
    const ray = new Ray()
    const hit = new Vector3()

    return function (this: Object3D, raycaster, intersections) {
      card.updateWorldMatrix(true, false)
      box.setFromObject(card)
      if (box.isEmpty()) return

      box.getBoundingSphere(sphere)
      if (!ray.copy(raycaster.ray).recast(raycaster.near).intersectSphere(sphere, hit)) return

      const distance = raycaster.ray.origin.distanceTo(hit)
      if (distance <= raycaster.far)
        intersections.push({ distance, point: hit.clone(), object: this })
    }
  }, [card])

  const handleTap = ({ nativeEvent, delta }: ThreeEvent<MouseEvent>) => {
    if (inputType.current !== 'touch' || delta > clickMoveTolerance) {
      previousTap.current = null
      return
    }

    const { clientX, clientY, timeStamp } = nativeEvent
    const lastTap = previousTap.current
    if (
      lastTap &&
      timeStamp - lastTap.time <= doubleTapInterval &&
      Math.hypot(clientX - lastTap.x, clientY - lastTap.y) <= doubleTapDistance
    ) {
      previousTap.current = null
      toggleCard()
      return
    }

    previousTap.current = { x: clientX, y: clientY, time: timeStamp }
  }

  return (
    <group
      raycast={raycast}
      onPointerDown={({ nativeEvent: { pointerType, isPrimary } }) => {
        inputType.current = isPrimary ? pointerType : ''
        if (inputType.current !== 'touch') previousTap.current = null
      }}
      onClick={handleTap}
      onDoubleClick={({ delta }) => {
        const pointerType = inputType.current
        if ((pointerType === 'mouse' || pointerType === 'pen') && delta <= clickMoveTolerance) {
          toggleCard()
        }
      }}
      onPointerMissed={() => {
        previousTap.current = null
      }}
    />
  )
}
