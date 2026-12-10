import { Vector3 } from 'three'

const FONT_URL = `${import.meta.env.BASE_URL}fonts/satisfy.vara.json`
const SCALE = 0.04
const SAMPLE_RESOLUTION = 1
const PARSE_TIME_LIMIT_MS = 12

interface VaraGlyph {
  paths: { mx: number; my: number; d: string; dy: number }[]
}

interface VaraFontData {
  c: Record<string, VaraGlyph>
}

export interface VaraFontOptions {
  letterSpacing: number
  spaceWidth: number
  maxWidth: number
  textAlign: 'left' | 'center' | 'right'
  lineHeight: number
  center: boolean
}

const defaultOptions: VaraFontOptions = {
  letterSpacing: 0,
  spaceWidth: 10,
  maxWidth: Infinity,
  textAlign: 'left',
  lineHeight: 1,
  center: false,
}

let fontRequest: Promise<VaraFontData> | undefined

function loadVaraFont() {
  fontRequest ??= fetch(FONT_URL)
    .then(response => {
      if (!response.ok) throw new Error('Failed to load the handwriting font')
      return response.json() as Promise<VaraFontData>
    })
    .catch(error => {
      fontRequest = undefined
      throw error
    })

  return fontRequest
}

export async function layoutVaraText(
  text: string,
  layout: Partial<VaraFontOptions>,
  isCancelled = () => false,
): Promise<Vector3[][]> {
  if (!text) return []

  const fontData = await loadVaraFont()
  if (isCancelled()) return []
  const options = { ...defaultOptions, ...layout }
  const pathElem = document.createElementNS('http://www.w3.org/2000/svg', 'path')

  const parseGlyph = (glyph: VaraGlyph) => {
    const paths: Vector3[][] = []
    let minX = Infinity
    let maxX = -Infinity

    if (!glyph.paths) return { paths, minX, maxX }

    glyph.paths.forEach(p => {
      pathElem.setAttribute('d', p.d)
      const len = pathElem.getTotalLength()
      if (len <= 0) return

      const points: Vector3[] = []
      const sampleCount = Math.ceil(len / SAMPLE_RESOLUTION) + 1

      for (let i = 0; i <= sampleCount; i++) {
        const pt = pathElem.getPointAtLength((i / sampleCount) * len)
        const x = ((p.mx || 0) + pt.x) * SCALE
        const y = -((p.dy || 0) + pt.y) * SCALE
        points.push(new Vector3(x, y, 0))

        if (x < minX) minX = x
        if (x > maxX) maxX = x
      }
      paths.push(points)
    })
    return { paths, minX, maxX }
  }

  const lines: { strokes: Vector3[][]; width: number }[] = []
  let currentLineStrokes: Vector3[][] = []
  let currentLineX = 0

  const paragraphs = text.split('\n')
  let loopStartTime = performance.now()

  for (const paragraph of paragraphs) {
    const words = paragraph.split(' ')

    for (const word of words) {
      if (performance.now() - loopStartTime > PARSE_TIME_LIMIT_MS) {
        await new Promise(resolve => setTimeout(resolve, 0))
        if (isCancelled()) return []
        loopStartTime = performance.now()
      }

      const wordStrokes: Vector3[][] = []
      let wordX = 0

      for (const char of word) {
        const glyph = fontData.c[char.charCodeAt(0)] || fontData.c['63']
        if (!glyph) continue

        const { paths, minX, maxX } = parseGlyph(glyph)

        if (paths.length > 0 && minX !== Infinity) {
          const shiftX = wordX - minX
          paths.forEach(pts => {
            wordStrokes.push(pts.map(p => new Vector3(p.x + shiftX, p.y, 0)))
          })
          const width = maxX - minX
          wordX += (width > 0 ? width : 10 * SCALE) + options.letterSpacing * SCALE
        } else {
          wordX += 10 * SCALE + options.letterSpacing * SCALE
        }
      }

      const spaceSize = currentLineX === 0 ? 0 : options.spaceWidth * SCALE
      const fitsOnLine =
        options.maxWidth === Infinity || currentLineX + spaceSize + wordX <= options.maxWidth

      if (!fitsOnLine && currentLineX > 0) {
        lines.push({ strokes: currentLineStrokes, width: currentLineX })
        currentLineStrokes = wordStrokes
        currentLineX = wordX
      } else {
        const startX = currentLineX + spaceSize
        wordStrokes.forEach(s => {
          currentLineStrokes.push(s.map(p => new Vector3(p.x + startX, p.y, 0)))
        })
        currentLineX += spaceSize + wordX
      }
    }
    lines.push({ strokes: currentLineStrokes, width: currentLineX })
    currentLineStrokes = []
    currentLineX = 0
  }

  const refWidth =
    options.maxWidth === Infinity ? Math.max(...lines.map(l => l.width)) : options.maxWidth

  const tempStrokes: Vector3[][] = []
  const bounds = {
    min: new Vector3(Infinity, Infinity, Infinity),
    max: new Vector3(-Infinity, -Infinity, -Infinity),
  }

  lines.forEach((line, i) => {
    const lineYBase = -i * options.lineHeight
    let lineXBase = 0

    if (options.textAlign === 'center') lineXBase = (refWidth - line.width) / 2
    else if (options.textAlign === 'right') lineXBase = refWidth - line.width

    line.strokes.forEach(stroke => {
      const alignedStroke = stroke.map(p => {
        const v = new Vector3(p.x + lineXBase, p.y + lineYBase, 0)
        bounds.min.min(v)
        bounds.max.max(v)
        return v
      })
      tempStrokes.push(alignedStroke)
    })
  })

  if (!tempStrokes.length) return []

  const globalOffset = new Vector3()

  if (options.center) {
    globalOffset.addVectors(bounds.min, bounds.max).multiplyScalar(-0.5)
  } else {
    globalOffset.set(-bounds.min.x, -bounds.max.y, 0)
  }

  for (const stroke of tempStrokes) {
    for (const point of stroke) point.add(globalOffset)
  }
  return tempStrokes
}
