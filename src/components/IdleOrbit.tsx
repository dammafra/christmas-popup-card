import type { CameraControlsImpl } from '@react-three/drei'
import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useRef } from 'react'
import { MathUtils, Vector3, type Vector3Tuple } from 'three'

const idleDelay = 3
const orbitSpeed = MathUtils.degToRad(-3)
// The reset and the orbit acceleration share duration and curve, so they move together.
const rampUpDuration = 5
const rampDownDuration = 0.8
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')

interface IdleOrbitProps {
  target: Vector3Tuple
  distance: number
  polar: number
}

/** Orbits the camera while idle and brings it back to its home view after the user moves it. */
export function IdleOrbit({ target, distance, polar }: IdleOrbitProps) {
  const controls = useThree(s => s.controls as CameraControlsImpl | null)
  const motion = useRef({
    idleTime: 0,
    pointerDown: false,
    dragging: false,
    orbit: 0,
    // The camera starts at home, so the first idle period only orbits.
    resetTime: rampUpDuration,
    resetFrom: null as { target: Vector3Tuple; radius: number; polar: number; zoom: number } | null,
    destination: { position: new Vector3(), target: new Vector3() },
  })

  // Remembers where the camera is heading, to tell user input apart from our own moves.
  const rememberDestination = (controls: CameraControlsImpl) => {
    const { destination } = motion.current
    controls.getPosition(destination.position)
    controls.getTarget(destination.target)
  }

  useEffect(() => {
    if (!controls) return
    const state = motion.current
    const position = new Vector3()
    const target = new Vector3()

    const interrupt = () => {
      state.idleTime = 0
      state.resetTime = 0
      state.resetFrom = null
    }
    const onControlStart = () => {
      state.pointerDown = true
      // Pressing a pointer can change the pending target before any drag occurs.
      rememberDestination(controls)
    }
    const onControl = () => {
      const moved =
        !controls.getPosition(position).equals(state.destination.position) ||
        !controls.getTarget(target).equals(state.destination.target)
      if (!moved) return

      rememberDestination(controls)
      state.dragging = state.pointerDown
      // The orbit must not fight the hand that grabbed the camera.
      if (state.dragging) state.orbit = 0
      interrupt()
    }
    const onControlEnd = () => {
      state.pointerDown = false
      if (state.dragging) interrupt()
      state.dragging = false
    }

    controls.addEventListener('controlstart', onControlStart)
    controls.addEventListener('control', onControl)
    controls.addEventListener('controlend', onControlEnd)
    return () => {
      controls.removeEventListener('controlstart', onControlStart)
      controls.removeEventListener('control', onControl)
      controls.removeEventListener('controlend', onControlEnd)
    }
  }, [controls])

  useFrame((_, delta) => {
    if (!controls) return
    const state = motion.current
    const step = Math.min(delta, 0.05)
    state.idleTime += delta
    const idle = !state.dragging && state.idleTime >= idleDelay
    const ramp = idle && !reducedMotion.matches ? step / rampUpDuration : -step / rampDownDuration
    state.orbit = MathUtils.clamp(state.orbit + ramp, 0, 1)

    if (idle && state.resetTime < rampUpDuration) {
      state.resetFrom ??= {
        target: controls.getTarget(new Vector3(), false).toArray(),
        radius: controls.distance,
        polar: controls.polarAngle,
        zoom: controls.camera.zoom,
      }
      state.resetTime = Math.min(state.resetTime + step, rampUpDuration)
      const progress = MathUtils.smoothstep(state.resetTime, 0, rampUpDuration)
      const { resetFrom } = state
      // Keep the current azimuth: the orbit goes on from the nearest point of its path.
      const azimuth = controls.azimuthAngle
      controls.lerp(
        { target: resetFrom.target, spherical: [resetFrom.radius, resetFrom.polar, azimuth] },
        { target, spherical: [distance, polar, azimuth] },
        progress,
      )
      controls.zoomTo(MathUtils.lerp(resetFrom.zoom, 1, progress))
      rememberDestination(controls)
    }

    if (state.orbit > 0) {
      controls.rotate(orbitSpeed * MathUtils.smoothstep(state.orbit, 0, 1) * step, 0)
      rememberDestination(controls)
    }
  })

  return null
}
