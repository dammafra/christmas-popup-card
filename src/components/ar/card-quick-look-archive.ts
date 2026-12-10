import {
  strToU8,
  unzipSync,
  zipSync,
  type Unzipped,
  type Zippable,
} from 'three/addons/libs/fflate.module.js'

export type ArchiveRequest =
  | { type: 'read'; archive: ArrayBuffer }
  | { type: 'pack'; cover: ArrayBuffer }

const coverTexture = 'textures/cover_Front.jpg'
const archiveWorker = self as unknown as Pick<Worker, 'onmessage' | 'postMessage'>
let files: Unzipped | undefined

archiveWorker.onmessage = ({ data }: MessageEvent<ArchiveRequest>) => {
  if (data.type === 'read') {
    files = unzipSync(new Uint8Array(data.archive))
    const cover = files[coverTexture]
    if (!cover) throw new Error('Missing cover texture')

    const buffer = new Uint8Array(cover).buffer
    archiveWorker.postMessage(buffer, [buffer])
    return
  }

  if (!files) throw new Error('Missing Quick Look archive')
  files[coverTexture] = new Uint8Array(data.cover)

  const archive: Zippable = {}
  let offset = 0
  for (const [name, content] of Object.entries(files)) {
    const header = 30 + strToU8(name).length
    // Each USDZ entry begins on a 64-byte boundary. The extra field has a 4-byte header.
    const padding = (64 - ((offset + header + 4) % 64)) % 64
    archive[name] = [content, { extra: { 0x1986: new Uint8Array(padding) } }]
    offset += header + 4 + padding + content.length
  }

  const bytes = zipSync(archive, { level: 0 })
  archiveWorker.postMessage(bytes.buffer, [bytes.buffer])
}
