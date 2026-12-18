import { Euler, Vector3 } from 'three'

import { cardTextLayout, layoutVaraText, type CardVariant, type ReceivedCardText } from '@utils'

import sleighAtlas from './sleigh-cover-atlas.json'
import treeAtlas from './tree-cover-atlas.json'

export const coverAtlases = { tree: treeAtlas, sleigh: sleighAtlas }

const coverWidth = 3.6623433
const coverHalfDepth = 2.5693183
const coverRightU = 1419.335 / 1420
const hingeV = 0.5060691
const outerV = { dedication: 1, message: 0.0121381 }
const sleighFaceWidth = 1012 / sleighAtlas.width

// For each face, normalized crop UVs at x=0, z=-halfDepth and the UV spans along X and Z.
function coverProjection(variant: CardVariant, page: keyof ReceivedCardText) {
  if (variant === 'tree') {
    return { u: 0, v: outerV[page], xu: 0, xv: hingeV - outerV[page], zu: coverRightU, zv: 0 }
  }
  return {
    u: page === 'dedication' ? 0 : 1,
    v: 0,
    xu: page === 'dedication' ? sleighFaceWidth : -sleighFaceWidth,
    xv: 0,
    zu: 0,
    zv: 1,
  }
}

function paintStrokes(
  ctx: CanvasRenderingContext2D,
  strokes: Vector3[][],
  page: keyof ReceivedCardText,
  variant: CardVariant,
) {
  const { width, height } = ctx.canvas
  const layout = cardTextLayout[page]
  const rotation = new Euler(...layout.rotation)
  const origin = new Vector3(...layout.position)
  const point = new Vector3()
  const { u, v, xu, xv, zu, zv } = coverProjection(variant, page)
  const faceWidth = xu + zu
  const faceHeight = xv + zv
  const xScale = Math.hypot(width * xu, height * xv) / coverWidth
  const zScale = Math.hypot(width * zu, height * zv) / (2 * coverHalfDepth)

  ctx.save()
  ctx.beginPath()
  ctx.rect(
    width * Math.min(u, u + faceWidth),
    height * Math.min(v, v + faceHeight),
    width * Math.abs(faceWidth),
    height * Math.abs(faceHeight),
  )
  ctx.clip()
  ctx.strokeStyle = '#000'
  ctx.lineWidth = layout.lineWidth * Math.sqrt(xScale * zScale)
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'

  for (const stroke of strokes) {
    ctx.beginPath()
    for (const [index, vertex] of stroke.entries()) {
      point.copy(vertex).multiplyScalar(layout.scale).applyEuler(rotation).add(origin)
      const x = point.x / coverWidth
      const z = (point.z + coverHalfDepth) / (2 * coverHalfDepth)
      const pixelX = width * (u + x * xu + z * zu)
      const pixelY = height * (v + x * xv + z * zv)
      if (index === 0) ctx.moveTo(pixelX, pixelY)
      else ctx.lineTo(pixelX, pixelY)
    }
    ctx.stroke()
  }
  ctx.restore()
}

export async function makeCoverTexture(
  source: CanvasImageSource,
  variant: CardVariant,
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
  const { x, y, width, height } = coverAtlases[variant]
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Unable to paint the card texture')

  ctx.drawImage(source, x, y, width, height, 0, 0, width, height)
  paintStrokes(ctx, dedication, 'dedication', variant)
  paintStrokes(ctx, message, 'message', variant)
  return canvas
}
