import { Euler, Vector3 } from 'three'

import { cardTextLayout, layoutVaraText, type ReceivedCardText } from '@utils'

// UV corners of the broad faces of coverFront in tree-popup-card-compressed.glb.
// USD uses an upward V axis, but both source images are drawn top-to-bottom.
const coverWidth = 3.6623433
const coverHalfDepth = 2.5693183
const coverRightU = 0.6930348
const hingeV = 0.5060691
const outerV = { dedication: 1, message: 0.0121381 }

function paintStrokes(
  ctx: CanvasRenderingContext2D,
  strokes: Vector3[][],
  page: keyof ReceivedCardText,
) {
  const { width, height } = ctx.canvas
  const layout = cardTextLayout[page]
  const rotation = new Euler(...layout.rotation)
  const origin = new Vector3(...layout.position)
  const point = new Vector3()
  const uScale = (width * coverRightU) / (2 * coverHalfDepth)
  const vScale = (height * (hingeV - outerV[page])) / coverWidth

  ctx.save()
  ctx.beginPath()
  ctx.rect(
    0,
    height * Math.min(hingeV, outerV[page]),
    width * coverRightU,
    height * Math.abs(hingeV - outerV[page]),
  )
  ctx.clip()
  ctx.strokeStyle = '#000'
  ctx.lineWidth = layout.lineWidth * Math.sqrt(uScale * Math.abs(vScale))
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'

  for (const stroke of strokes) {
    ctx.beginPath()
    for (const [index, vertex] of stroke.entries()) {
      point.copy(vertex).multiplyScalar(layout.scale).applyEuler(rotation).add(origin)
      const u = (point.z + coverHalfDepth) * uScale
      const v = outerV[page] * height + point.x * vScale
      if (index === 0) ctx.moveTo(u, v)
      else ctx.lineTo(u, v)
    }
    ctx.stroke()
  }
  ctx.restore()
}

export async function makeCardTexture(
  source: CanvasImageSource,
  width: number,
  height: number,
  card: ReceivedCardText,
  signal: AbortSignal,
) {
  signal.throwIfAborted()
  const isCancelled = () => signal.aborted
  const [dedication, message] = await Promise.all([
    layoutVaraText(card.dedication, cardTextLayout.dedication, isCancelled),
    layoutVaraText(card.message, cardTextLayout.message, isCancelled),
  ])
  signal.throwIfAborted()

  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Unable to paint the card texture')

  ctx.drawImage(source, 0, 0)
  paintStrokes(ctx, dedication, 'dedication')
  paintStrokes(ctx, message, 'message')
  return canvas
}
