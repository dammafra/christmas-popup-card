import { useSpring } from '@react-spring/three'
import { useAnimations, useGLTF } from '@react-three/drei'
import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef, useState } from 'react'
import { AnimationClip, FrontSide, LoopOnce, Mesh, MeshStandardMaterial, Object3D } from 'three'

import { DirectionPhase, EditorPhase, useDirection, useEditor } from '@stores'
import {
  cardProfiles,
  createCardInteriorVisibility,
  receivedCardVariant,
  type CardLight,
  type CardVariant,
} from '@utils'

import { CardFoldTarget } from './CardFoldTarget'
import { Dedication } from './Dedication'
import { DedicationEditor } from './DedicationEditor'
import { Glow } from './Glow'
import { Message } from './Message'
import { MessageEditor } from './MessageEditor'

function prepareCard(
  scene: Object3D,
  cover: Object3D,
  maxAnisotropy: number,
  rules: readonly CardLight[],
) {
  const lights = rules.map(rule => ({ rule, materials: new Set<MeshStandardMaterial>() }))

  scene.traverse(obj => {
    if (obj.name === 'coverFront') obj.add(cover)
    if (!(obj instanceof Mesh)) return

    obj.castShadow = true
    obj.receiveShadow = true

    const materials = Array.isArray(obj.material) ? obj.material : [obj.material]
    for (const material of materials) {
      if (!(material instanceof MeshStandardMaterial)) continue

      material.side = FrontSide
      if (material.map) {
        material.map.anisotropy = maxAnisotropy
        material.map.needsUpdate = true
      }

      const light = lights.find(({ rule }) => rule.matches(obj, material))
      if (!light) continue

      const { rule } = light
      if (rule.color !== undefined) material.emissive.set(rule.color)
      if (rule.toneMapped !== undefined) material.toneMapped = rule.toneMapped
      material.emissiveIntensity = rule.intensity(0, 0, false)
      light.materials.add(material)
    }
  })

  return lights
}

function updateLights(materials: ReadonlySet<MeshStandardMaterial>, intensity: number) {
  for (const material of materials) material.emissiveIntensity = intensity
}

export function PopupCard() {
  const variant = useEditor(s => s.card)
  return <AnimatedPopupCard key={variant} variant={variant} />
}

function AnimatedPopupCard({ variant }: { variant: CardVariant }) {
  const editMode = useEditor(s => s.enabled)
  const editorPhase = useEditor(s => s.phase)
  const directionPhase = useDirection(s => s.phase)
  const canFold = editMode
    ? editorPhase >= EditorPhase.PREVIEW
    : directionPhase === DirectionPhase.END
  const gl = useThree(s => s.gl)
  const get = useThree(s => s.get)
  const profile = cardProfiles[variant]
  const { scene: asset, animations } = useGLTF(profile.url)
  const { scene, setInteriorVisible } = useMemo(() => {
    const scene = asset.clone()
    // Capture the model's branches before prepareCard attaches the cover text.
    return { scene, setInteriorVisible: createCardInteriorVisibility(scene) }
  }, [asset])
  const { actions } = useAnimations<AnimationClip>(animations, scene)

  const animationTimeScale = 1.5
  const openAction = useRef(actions.open!)
  const bounceAction = useRef(actions.bounce!)

  const coverRef = useRef<Object3D>(null!)
  const lights = useRef<ReturnType<typeof prepareCard>>([])
  const [lightsOn, setLightsOn] = useState(false)

  useEffect(() => {
    const direction = useDirection.getState()
    if (direction.phase === DirectionPhase.LOADING) direction.setPhase(DirectionPhase.DEDICATION)
  }, [])

  useEffect(() => {
    lights.current = prepareCard(
      scene,
      coverRef.current,
      gl.capabilities.getMaxAnisotropy(),
      profile.lights,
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
  }, [gl, get, scene, setInteriorVisible, profile])

  useEffect(() => {
    const open = openAction.current
    const bounce = bounceAction.current
    const duration = open.getClip().duration
    const fadeTime = 0.25
    let timeout: number | undefined
    let target: boolean | undefined

    function synchronize() {
      const isOpen = useDirection.getState().open
      if (isOpen === target) return
      target = isOpen

      const lastTime = Math.max(0, Math.min(open.time, duration))
      clearTimeout(timeout)
      open.reset()
      bounce.stop()
      open.timeScale = isOpen ? animationTimeScale : -animationTimeScale
      open.time = lastTime
      open.play()

      if (!isOpen) {
        setLightsOn(false)
        return
      }

      const delay = Math.max(0, ((duration - fadeTime - lastTime) / animationTimeScale) * 1000)
      timeout = window.setTimeout(() => {
        bounce.reset()
        bounce.play()
        open.crossFadeTo(bounce, fadeTime, false)
        setLightsOn(true)
      }, delay)
    }

    const unsubscribeDirection = useDirection.subscribe(synchronize)
    synchronize()

    return () => {
      unsubscribeDirection()
      clearTimeout(timeout)
    }
  }, [])

  const { lightLevel } = useSpring({
    from: { lightLevel: 0 },
    to: { lightLevel: lightsOn ? 1 : 0 },
    config: { duration: lightsOn ? 2000 : 500 },
    loop: lightsOn ? { reverse: true } : false,
  })

  useFrame(({ clock }) => {
    setInteriorVisible(useDirection.getState().open || openAction.current.time > 0)
    const level = lightLevel.get()
    for (const { rule, materials } of lights.current) {
      updateLights(materials, rule.intensity(clock.elapsedTime, level, lightsOn))
    }
  })

  return (
    <>
      <primitive object={scene} dispose={null} />
      {canFold && <CardFoldTarget card={scene} />}

      <group ref={coverRef}>
        {!editMode && <Dedication />}
        {!editMode && <Message />}
        <DedicationEditor />
        <MessageEditor />
      </group>

      <Glow show={lightsOn} {...profile.glow} />
    </>
  )
}

useGLTF.preload(cardProfiles[receivedCardVariant].url)
