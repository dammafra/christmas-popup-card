import { useSpring } from '@react-spring/three'
import { useAnimations, useGLTF } from '@react-three/drei'
import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef, useState, type JSX } from 'react'
import { AnimationClip, FrontSide, LoopOnce, Mesh, MeshStandardMaterial, Object3D } from 'three'

import { DirectionPhase, EditorPhase, useDirection, useEditor } from '@stores'
import { cardModelURL, createCardInteriorVisibility } from '@utils'

import { CardFoldTarget } from './CardFoldTarget'
import { Dedication } from './Dedication'
import { DedicationEditor } from './DedicationEditor'
import { Glow } from './Glow'
import { Message } from './Message'
import { MessageEditor } from './MessageEditor'

function prepareCard(scene: Object3D, cover: Object3D, maxAnisotropy: number) {
  const emissiveMaterials: MeshStandardMaterial[] = []

  scene.traverse(obj => {
    if (!(obj instanceof Mesh)) return

    obj.castShadow = true
    obj.receiveShadow = true

    if (obj.name === 'coverFront') obj.add(cover)

    const material = obj.material
    if (!(material instanceof MeshStandardMaterial)) return

    material.side = FrontSide
    if (material.map) {
      material.map.anisotropy = maxAnisotropy
      material.map.needsUpdate = true
    }

    if (obj.name.includes('tree')) {
      material.toneMapped = false
      material.emissive.set('gold')
      emissiveMaterials.push(material)
    }
  })

  return emissiveMaterials
}

function updateTreeGlow(materials: MeshStandardMaterial[], intensity: number) {
  for (const material of materials) {
    material.emissiveIntensity = intensity
  }
}

export function PopupCard(props: JSX.IntrinsicElements['group']) {
  const setPhase = useDirection(s => s.setPhase)
  const openTrigger = useDirection(s => s.open)
  const editMode = useEditor(s => s.enabled)
  const editorPhase = useEditor(s => s.phase)
  const directionPhase = useDirection(s => s.phase)
  const canFold = editMode
    ? editorPhase >= EditorPhase.PREVIEW
    : directionPhase === DirectionPhase.END
  const gl = useThree(s => s.gl)
  const get = useThree(s => s.get)
  const { scene: asset, animations } = useGLTF(cardModelURL)
  const { scene, setInteriorVisible } = useMemo(() => {
    const scene = asset.clone()
    // Capture the model's branches before prepareCard attaches the cover text.
    return { scene, setInteriorVisible: createCardInteriorVisibility(scene) }
  }, [asset])
  const { actions } = useAnimations<AnimationClip>(animations, scene)

  const animationTimeScale = 1.5
  const openAction = useRef(actions.open!)
  const bounceAction = useRef(actions.bounce!)
  const bounceStarted = useRef(false)

  const coverRef = useRef<Object3D>(null!)
  const emissiveMaterialsRef = useRef<MeshStandardMaterial[]>([])
  const [glow, setGlow] = useState(false)

  useEffect(() => {
    setPhase(DirectionPhase.DEDICATION)
  }, [setPhase])

  useEffect(() => {
    emissiveMaterialsRef.current = prepareCard(
      scene,
      coverRef.current,
      gl.capabilities.getMaxAnisotropy(),
    )

    // Warm-up render with the interior shown: compiles its shaders and uploads its textures now, not on first open.
    const { scene: root, camera } = get()
    setInteriorVisible(true)
    gl.render(root, camera)
    setInteriorVisible(false)

    openAction.current.setLoop(LoopOnce, 1)
    openAction.current.clampWhenFinished = true

    bounceAction.current.setLoop(LoopOnce, 1)
    bounceAction.current.clampWhenFinished = true
  }, [gl, get, scene, setInteriorVisible])

  useEffect(() => {
    const open = openAction.current
    const bounce = bounceAction.current
    const duration = open.getClip().duration
    const lastTime = Math.max(0, Math.min(open.time, duration))

    open.reset()
    bounce.stop()
    bounceStarted.current = false

    open.timeScale = openTrigger ? animationTimeScale : -animationTimeScale
    open.time = lastTime
    open.play()

    if (!openTrigger) return

    const fadeTime = 0.25
    const delay = Math.max(0, ((duration - fadeTime - lastTime) / animationTimeScale) * 1000)
    const timeout = window.setTimeout(() => {
      bounce.reset()
      bounce.play()
      open.crossFadeTo(bounce, fadeTime, false)
      bounceStarted.current = true
    }, delay)

    return () => clearTimeout(timeout)
  }, [openTrigger])

  const { emissiveIntensity } = useSpring({
    from: { emissiveIntensity: 0 },
    to: { emissiveIntensity: glow ? 5 : 0 },
    config: { duration: glow ? 2000 : 500 }, // speed of blink
    loop: { reverse: true },
  })

  useFrame(() => {
    setInteriorVisible(openTrigger || openAction.current.time > 0)
    if (glow !== bounceStarted.current) setGlow(bounceStarted.current)

    updateTreeGlow(emissiveMaterialsRef.current, emissiveIntensity.get())
  })

  return (
    <>
      <primitive object={scene} {...props} dispose={null} />
      {canFold && <CardFoldTarget card={scene} />}

      <group ref={coverRef}>
        {!editMode && <Dedication />}
        {!editMode && <Message />}
        <DedicationEditor />
        <MessageEditor />
      </group>

      <Glow show={glow} />
    </>
  )
}

useGLTF.preload(cardModelURL)
