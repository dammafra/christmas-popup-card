import {
  AnimationMixer,
  type AnimationClip,
  Box3,
  DirectionalLight,
  Group,
  HemisphereLight,
  LoopOnce,
  type Material,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PerspectiveCamera,
  Raycaster,
  RingGeometry,
  Scene,
  Source,
  Texture,
  Vector3,
  WebGLRenderer,
} from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'

import {
  cardProfiles,
  createCardInteriorVisibility,
  type CardVariant,
  type ReceivedCardText,
} from '@utils'

import { coverAtlases, makeCoverTexture } from './card-ar-texture'

export type CardARStage = 'placing' | 'placed'

async function personalizeCover(
  model: Group,
  variant: CardVariant,
  cardText: ReceivedCardText,
  signal: AbortSignal,
) {
  const cover = model.getObjectByName('coverFront')
  const faces = new Map<Mesh, MeshStandardMaterial>()
  cover?.traverse(object => {
    if (!(object instanceof Mesh) || !(object.material instanceof MeshStandardMaterial)) return
    const material = object.material
    const printedFace =
      variant === 'tree'
        ? object === cover
        : material.name === 'Printed outer cover' || material.name === 'Printed periwinkle endpaper'
    if (printedFace) faces.set(object, material)
  })
  if (faces.size !== (variant === 'tree' ? 1 : 2)) throw new Error('Missing printed cover faces')

  const originalMap = faces.values().next().value?.map
  if (!originalMap) throw new Error('Missing cover texture')

  const { image } = originalMap
  if (!(image instanceof ImageBitmap) && !(image instanceof HTMLImageElement)) {
    throw new Error('Unsupported cover texture')
  }
  const canvas = await makeCoverTexture(image, variant, cardText, signal)
  const { atlasWidth, atlasHeight, x, y, width, height } = coverAtlases[variant]
  const map = originalMap.clone()
  map.source = new Source(canvas)
  map.repeat.set(atlasWidth / width, atlasHeight / height)
  map.offset.set(-x / width, -y / height)
  map.needsUpdate = true

  return Array.from(faces, ([face, originalMaterial]) => {
    const material = originalMaterial.clone()
    material.map = map
    face.material = material
    return material
  })
}

export interface PreparedCardAR {
  model: Group
  clip: AnimationClip
  dispose: () => void
}

export async function prepareCardAR(
  variant: CardVariant,
  cardText: ReceivedCardText,
  signal: AbortSignal,
): Promise<PreparedCardAR> {
  signal.throwIfAborted()
  const { scene: model, animations } = await new GLTFLoader().loadAsync(cardProfiles[variant].url)
  const geometries = new Set<Mesh['geometry']>()
  const materials = new Set<Material>()
  model.traverse(object => {
    if (!(object instanceof Mesh)) return
    geometries.add(object.geometry)
    const entries = Array.isArray(object.material) ? object.material : [object.material]
    for (const material of entries) {
      materials.add(material)
      if (variant === 'tree' && material instanceof MeshStandardMaterial && material.emissiveMap) {
        material.emissive.set('gold')
      }
    }
  })

  function dispose() {
    const textures = new Set<Texture>()
    for (const geometry of geometries) geometry.dispose()
    for (const material of materials) {
      for (const value of Object.values(material)) {
        if (value instanceof Texture) textures.add(value)
      }
      material.dispose()
    }
    const images = new Set<ImageBitmap>()
    for (const texture of textures) {
      texture.dispose()
      if (texture.image instanceof ImageBitmap) images.add(texture.image)
    }
    for (const image of images) image.close()
  }

  try {
    signal.throwIfAborted()
    for (const material of await personalizeCover(model, variant, cardText, signal)) {
      materials.add(material)
    }

    const clip = animations.find(animation => animation.name === 'open')
    if (!clip) throw new Error('The card has no opening animation')

    const mixer = new AnimationMixer(model)
    const action = mixer.clipAction(clip).setLoop(LoopOnce, 1).play()
    action.clampWhenFinished = true
    action.time = clip.duration
    mixer.update(0)
    const bounds = new Box3().setFromObject(model)
    mixer.stopAllAction()

    const size = bounds.getSize(new Vector3())
    const scale = 0.21 / Math.max(size.x, size.z)
    const center = bounds.getCenter(new Vector3())
    model.scale.multiplyScalar(scale)
    model.position.addScaledVector(new Vector3(center.x, bounds.min.y, center.z), -scale)
    return { model, clip, dispose }
  } catch (error) {
    dispose()
    throw error
  }
}

export async function renderCardAR(
  session: XRSession,
  signal: AbortSignal,
  prepared: PreparedCardAR,
  onStage: (stage: CardARStage) => void,
) {
  // Each session owns its transforms. Geometry and textures belong to the prepared card.
  const model = prepared.model.clone()
  const setInteriorVisible = createCardInteriorVisibility(model)
  const scene = new Scene()
  const camera = new PerspectiveCamera()
  const mixer = new AnimationMixer(model)
  const card = new Group()

  const ring = new Mesh(
    new RingGeometry(0.035, 0.041, 32).rotateX(-Math.PI / 2),
    new MeshBasicMaterial({ color: 0xffffff }),
  )
  ring.matrixAutoUpdate = false
  ring.visible = false
  card.visible = false
  card.add(model)
  scene.add(ring, card, new HemisphereLight(0xfff8ee, 0x888888, 2))
  const light = new DirectionalLight(0xfff3e5, 2)
  light.position.set(1, 3, 2)
  scene.add(light)

  const raycaster = new Raycaster()
  let renderer: WebGLRenderer | undefined
  let hitTest: XRHitTestSource | undefined
  let select: ((event: XRInputSourceEvent) => void) | undefined

  function dispose() {
    signal.removeEventListener('abort', dispose)
    if (select) session.removeEventListener('select', select)
    hitTest?.cancel()
    renderer?.setAnimationLoop(null)
    renderer?.dispose()
    mixer.stopAllAction()
    ring.geometry.dispose()
    ring.material.dispose()
  }

  try {
    signal.throwIfAborted()
    const action = mixer.clipAction(prepared.clip).setLoop(LoopOnce, 1)
    action.clampWhenFinished = true
    action.play()
    mixer.update(0)
    action.paused = true

    const viewerSpace = await session.requestReferenceSpace('viewer')
    hitTest = await session.requestHitTestSource?.({ space: viewerSpace })
    signal.throwIfAborted()
    if (!hitTest) throw new Error('Surface tracking is unavailable')

    const xrRenderer = new WebGLRenderer({ alpha: true, antialias: true })
    renderer = xrRenderer
    xrRenderer.xr.enabled = true
    xrRenderer.xr.setReferenceSpaceType('local')
    await xrRenderer.xr.setSession(session)
    signal.throwIfAborted()
    signal.addEventListener('abort', dispose, { once: true })

    const referenceSpace = xrRenderer.xr.getReferenceSpace()
    if (!referenceSpace) throw new Error('The AR reference space is unavailable')

    let open = false
    select = (event: XRInputSourceEvent) => {
      if (action.isRunning()) return
      if (!card.visible && !ring.visible) return

      const pose = event.frame.getPose(event.inputSource.targetRaySpace, referenceSpace)
      if (!card.visible) {
        const viewer = pose?.transform.position
        card.position.setFromMatrixPosition(ring.matrix)
        if (viewer) {
          card.rotation.y = Math.atan2(viewer.x - card.position.x, viewer.z - card.position.z)
        }
        card.visible = true
        ring.visible = false
        hitTest?.cancel()
        hitTest = undefined
        onStage('placed')
        return
      }

      if (!pose) return
      const { position, orientation } = pose.transform
      raycaster.ray.origin.set(position.x, position.y, position.z)
      raycaster.ray.direction.set(0, 0, -1).applyQuaternion(orientation)
      card.updateMatrixWorld(true)
      if (!raycaster.intersectObject(model, true).length) return

      open = !open
      const time = action.time
      action.reset().setEffectiveTimeScale(open ? 1.5 : -1.5)
      action.time = time
      action.play()
    }
    session.addEventListener('select', select)

    let previousTime: number | undefined
    xrRenderer.setAnimationLoop((time, frame) => {
      if (hitTest && frame) {
        const pose = frame.getHitTestResults(hitTest)[0]?.getPose(referenceSpace)
        ring.visible = Boolean(pose && pose.transform.matrix[5] > 0.8)
        if (pose && ring.visible) {
          const { x, y, z } = pose.transform.position
          ring.matrix.makeTranslation(x, y + 0.001, z)
          ring.matrixWorldNeedsUpdate = true
        }
      }
      mixer.update(Math.min((time - (previousTime ?? time)) / 1000, 0.05))
      setInteriorVisible(open || action.time > 0)
      previousTime = time
      xrRenderer.render(scene, camera)
    })
    onStage('placing')
  } catch (error) {
    dispose()
    throw error
  }
}
