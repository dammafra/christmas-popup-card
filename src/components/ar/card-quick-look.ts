import type { ReceivedCardText } from '@utils'

import type { ArchiveRequest } from './card-quick-look-archive'
import { makeCardTexture } from './card-ar-texture'

function loadCover(url: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = () => reject(new Error('Unable to decode the cover texture'))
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
    worker.postMessage(request, [request.type === 'read' ? request.archive : request.cover])
  }).finally(() => {
    if (cancel) signal.removeEventListener('abort', cancel)
    worker.onmessage = null
    worker.onerror = null
    worker.onmessageerror = null
  })
}

export async function makePersonalizedUSDZ(
  url: string,
  card: ReceivedCardText,
  signal: AbortSignal,
) {
  const response = await fetch(url, { signal })
  if (!response.ok) throw new Error('Unable to load the Quick Look card')
  const archive = await response.arrayBuffer()
  signal.throwIfAborted()

  const worker = new Worker(new URL('./card-quick-look-archive.ts', import.meta.url), {
    type: 'module',
  })

  try {
    const cover = await requestArchive(worker, { type: 'read', archive }, signal)
    const imageURL = URL.createObjectURL(new Blob([cover], { type: 'image/jpeg' }))
    let canvas: HTMLCanvasElement

    try {
      const image = await loadCover(imageURL)
      canvas = await makeCardTexture(image, image.naturalWidth, image.naturalHeight, card, signal)
    } finally {
      URL.revokeObjectURL(imageURL)
    }

    const jpeg = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        blob => {
          if (blob) resolve(blob)
          else reject(new Error('Unable to encode the cover texture'))
        },
        'image/jpeg',
        0.93,
      )
    })
    const texture = await jpeg.arrayBuffer()
    const bytes = await requestArchive(worker, { type: 'pack', cover: texture }, signal)
    return new Blob([bytes], { type: 'model/vnd.usdz+zip' })
  } finally {
    worker.terminate()
  }
}
