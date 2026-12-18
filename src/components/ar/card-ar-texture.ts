import { Euler, Vector3 } from 'three'

import {
  cardTextLayout,
  cardVariant,
  layoutVaraText,
  type CardVariant,
  type ReceivedCardText,
} from '@utils'

import sleighAtlas from './sleigh-cover-atlas.json'
import treeAtlas from './tree-cover-atlas.json'

const coverWidth = 3.6623433
const coverHalfDepth = 2.5693183

// Where a page lands in the cropped atlas: its UV at x=0, z=-halfDepth and its UV spans along X and Z.
interface PageProjection {
  u: number
  v: number
  xu: number
  xv: number
  zu: number
  zv: number
}

interface CardCover {
  atlas: typeof treeAtlas
  /** Materials of the printed cover faces that carry the handwriting. */
  materials: readonly string[]
  pages: Record<keyof ReceivedCardText, PageProjection>
}

const treeRightU = 1419.335 / 1420
const treeHingeV = 0.5060691
const treeMessageV = 0.0121381
const sleighFaceU = 1012 / sleighAtlas.width

const covers = {
  tree: {
    atlas: treeAtlas,
    materials: ['coverBack'],
    pages: {
      dedication: { u: 0, v: 1, xu: 0, xv: treeHingeV - 1, zu: treeRightU, zv: 0 },
      message: {
        u: 0,
        v: treeMessageV,
        xu: 0,
        xv: treeHingeV - treeMessageV,
        zu: treeRightU,
        zv: 0,
      },
    },
  },
  sleigh: {
    atlas: sleighAtlas,
    materials: ['Printed outer cover', 'Printed periwinkle endpaper'],
    pages: {
      dedication: { u: 0, v: 0, xu: sleighFaceU, xv: 0, zu: 0, zv: 1 },
      message: { u: 1, v: 0, xu: -sleighFaceU, xv: 0, zu: 0, zv: 1 },
    },
  },
} satisfies Record<CardVariant, CardCover>

export const cardCover: CardCover = covers[cardVariant]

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
  const { u, v, xu, xv, zu, zv } = cardCover.pages[page]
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
  const { x, y, width, height } = cardCover.atlas
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Unable to paint the card texture')

  ctx.drawImage(source, x, y, width, height, 0, 0, width, height)
  paintStrokes(ctx, dedication, 'dedication')
  paintStrokes(ctx, message, 'message')
  return canvas
}
