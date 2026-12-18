import {
  quickLookTemplateURL,
  sleighQuickLookURL,
  type CardVariant,
  type ReceivedCardText,
} from '@utils'

import treeCoverLayer from './card-cover.usdc?url&inline'
import type { ArchiveRequest } from './card-quick-look-archive'
import { makeCoverTexture } from './card-ar-texture'
import sleighCoverLayer from './sleigh-cover.usdc?url&inline'

const templates = {
  tree: { url: quickLookTemplateURL, layer: treeCoverLayer, atlas: 'textures/card_atlas.jpg' },
  sleigh: { url: sleighQuickLookURL, layer: sleighCoverLayer, atlas: 'textures/sleigh_atlas.jpg' },
} satisfies Record<CardVariant, { url: string; layer: string; atlas: string }>

function loadAtlas(url: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = () => reject(new Error('Unable to decode the card atlas'))
    image.src = url
  })
}

function requestArchive(worker: Worker, request: ArchiveRequest, signal: AbortSignal) {
  let cancel: (() => void) | undefined

  return new Promise<ArrayBuffer>((resolve, reject) => {
    signal.throwIfAborted()
    cancel = () => reject(signal.reason)
    signal.addEventListener('abort', cancel, { once: true })
    worker.onmessage = (event: MessageEvent<ArrayBuffer>) => resolve(event.data)
    worker.onerror = event => reject(new Error(event.message || 'Unable to prepare the USDZ'))
    worker.onmessageerror = () => reject(new Error('Unable to read the USDZ worker response'))
    const buffers = request.type === 'read' ? [request.archive] : [request.cover, request.layer]
    worker.postMessage(request, buffers)
  }).finally(() => {
    if (cancel) signal.removeEventListener('abort', cancel)
    worker.onmessage = null
    worker.onerror = null
    worker.onmessageerror = null
  })
}

export async function makePersonalizedUSDZ(
  variant: CardVariant,
  card: ReceivedCardText,
  signal: AbortSignal,
) {
  const template = templates[variant]
  const [response, layerResponse] = await Promise.all([
    fetch(template.url, { signal }),
    fetch(template.layer, { signal }),
  ])
  if (!response.ok || !layerResponse.ok) throw new Error('Unable to load the Quick Look card')
  const [archive, layer] = await Promise.all([response.arrayBuffer(), layerResponse.arrayBuffer()])
  signal.throwIfAborted()

  const worker = new Worker(new URL('./card-quick-look-archive.ts', import.meta.url), {
    type: 'module',
  })

  try {
    const atlas = await requestArchive(
      worker,
      { type: 'read', archive, atlas: template.atlas },
      signal,
    )
    const imageURL = URL.createObjectURL(new Blob([atlas], { type: 'image/jpeg' }))
    let canvas: HTMLCanvasElement

    try {
      const image = await loadAtlas(imageURL)
      canvas = await makeCoverTexture(image, variant, card, signal)
    } finally {
      URL.revokeObjectURL(imageURL)
    }

    const jpeg = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        blob => {
          if (blob) resolve(blob)
          else reject(new Error('Unable to encode the front cover'))
        },
        'image/jpeg',
        0.93,
      )
    })
    const cover = await jpeg.arrayBuffer()
    const bytes = await requestArchive(worker, { type: 'pack', cover, layer }, signal)
    return new Blob([bytes], { type: 'model/vnd.usdz+zip' })
  } finally {
    worker.terminate()
  }
}
