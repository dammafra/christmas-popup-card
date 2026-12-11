import { CameraControlsImpl } from '@react-three/drei'
import { MathUtils, Vector3, type Vector3Tuple } from 'three'

export const overviewAzimuth = MathUtils.degToRad(20)
export const overviewPolar = MathUtils.degToRad(60)
const idleDelayMs = 3000
const returnDuration = 2.4
const returnPause = 1
const orbitStartTime = returnDuration + returnPause
const orbitSpeed = MathUtils.degToRad(-3)
const orbitRampDuration = 0.6

export class OverviewCameraControls extends CameraControlsImpl {
  offsetAzimuth(angle: number) {
    // Keep the manual rotation target and damping while adding the automatic orbit.
    this._spherical.theta += angle
    this._sphericalEnd.theta += angle
    this._needsUpdate = true
  }

  trackDestination() {
    const spherical = this._sphericalEnd.clone()
    const target = this._targetEnd.clone()
    let zoom = this._zoomEnd

    return {
      hasChanged: () =>
        this._sphericalEnd.radius !== spherical.radius ||
        this._sphericalEnd.phi !== spherical.phi ||
        this._sphericalEnd.theta !== spherical.theta ||
        !target.equals(this._targetEnd) ||
        zoom !== this._zoomEnd,
      sync: () => {
        spherical.copy(this._sphericalEnd)
        target.copy(this._targetEnd)
        zoom = this._zoomEnd
      },
    }
  }
}

type CameraView = {
  target: Vector3Tuple
  spherical: [radius: number, polar: number, azimuth: number]
}

export function createOverviewMotion(
  controls: OverviewCameraControls,
  distance: number,
  targetY: number,
) {
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
  const home: CameraView = {
    target: [0, targetY, 0],
    spherical: [distance, overviewPolar, overviewAzimuth],
  }
  let returnFrom: (CameraView & { zoom: number }) | undefined
  let elapsed = orbitStartTime
  let resumeAt = performance.now() + idleDelayMs
  let pointerDown = false
  let dragging = false
  let orbitProgress = 0
  const destination = controls.trackDestination()

  const postpone = () => {
    resumeAt = performance.now() + idleDelayMs
    elapsed = 0
    returnFrom = undefined
  }
  const startControl = () => {
    pointerDown = true
    // Pressing a pointer can change the pending target before any drag occurs.
    destination.sync()
  }
  const move = () => {
    if (!destination.hasChanged()) return

    destination.sync()
    dragging = pointerDown
    postpone()
  }
  const endControl = () => {
    pointerDown = false
    if (dragging) postpone()
    dragging = false
  }

  controls.addEventListener('controlstart', startControl)
  controls.addEventListener('controlend', endControl)
  controls.addEventListener('control', move)

  return {
    update(delta: number) {
      const idle = !dragging && performance.now() >= resumeAt
      const step = Math.min(delta, 0.05)
      if (idle && elapsed < orbitStartTime) {
        const returning = elapsed < returnDuration
        elapsed += step
        if (!returning) return

        returnFrom ??= {
          target: controls.getTarget(new Vector3(), false).toArray(),
          spherical: [
            controls.distance,
            controls.polarAngle,
            // Use the equivalent angle nearest the home view.
            controls.azimuthAngle +
              2 * Math.PI * Math.round((overviewAzimuth - controls.azimuthAngle) / (2 * Math.PI)),
          ],
          zoom: controls.camera.zoom,
        }
        const progress = MathUtils.smootherstep(elapsed, 0, returnDuration)
        controls.lerp(returnFrom, home, progress)
        controls.zoomTo(MathUtils.lerp(returnFrom.zoom, 1, progress))
        destination.sync()
        return
      }

      const rampDirection = idle && !reducedMotion.matches ? 1 : -1
      orbitProgress = MathUtils.clamp(
        orbitProgress + (rampDirection * step) / orbitRampDuration,
        0,
        1,
      )
      if (orbitProgress > 0) {
        const speed = orbitSpeed * MathUtils.smoothstep(orbitProgress, 0, 1)
        controls.offsetAzimuth(speed * step)
        destination.sync()
      }
    },
    dispose() {
      controls.removeEventListener('controlstart', startControl)
      controls.removeEventListener('controlend', endControl)
      controls.removeEventListener('control', move)
    },
  }
}
