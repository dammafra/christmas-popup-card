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
    // Shift both angles so the orbit adds to manual input without changing its damping.
    this._spherical.theta += angle
    this._sphericalEnd.theta += angle
    this._needsUpdate = true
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
  let dragging = false
  let orbitProgress = 0

  const postpone = () => {
    resumeAt = performance.now() + idleDelayMs
    elapsed = 0
    returnFrom = undefined
  }
  const startDrag = () => {
    dragging = true
    postpone()
  }
  const endDrag = () => {
    dragging = false
    postpone()
  }

  controls.addEventListener('controlstart', startDrag)
  controls.addEventListener('controlend', endDrag)
  controls.addEventListener('control', postpone)

  return {
    update(delta: number) {
      const idle = !dragging && performance.now() >= resumeAt
      const step = Math.min(delta, 0.05)
      if (idle && elapsed < returnDuration) {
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
        elapsed += step
        const progress = MathUtils.smootherstep(elapsed, 0, returnDuration)
        controls.lerp(returnFrom, home, progress)
        controls.zoomTo(MathUtils.lerp(returnFrom.zoom, 1, progress))
        return
      }

      if (idle && elapsed < orbitStartTime) {
        elapsed += step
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
      }
    },
    dispose() {
      controls.removeEventListener('controlstart', startDrag)
      controls.removeEventListener('controlend', endDrag)
      controls.removeEventListener('control', postpone)
    },
  }
}
