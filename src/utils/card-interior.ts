import type { Object3D } from 'three'

export function createCardInteriorVisibility(model: Object3D) {
  const front = model.getObjectByName('coverFront')
  const back = model.getObjectByName('coverBack')
  const root = front?.parent
  if (!front || !back || !root || back.parent !== root) return () => {}

  // The covers are siblings. The popup branches hang from their parent or from the covers.
  // GLTFLoader puts the original node name in userData; cover primitives lack it.
  const interior = [
    ...root.children.filter(child => child !== front && child !== back),
    ...[...front.children, ...back.children].filter(child => child.userData.name),
  ].filter(child => child.visible)

  let wasVisible = true
  return (visible: boolean) => {
    if (visible === wasVisible) return
    wasVisible = visible
    for (const child of interior) child.visible = visible
  }
}
