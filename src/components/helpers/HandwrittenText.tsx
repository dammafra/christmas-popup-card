import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useState, type JSX } from 'react'
import { Box3, CanvasTexture, LinearFilter, Vector3 } from 'three'

import { layoutVaraText, type VaraFontOptions } from '@utils'

const EMPTY_STROKES: Vector3[][] = []

function useVaraFont(text: string, layout: VaraFontOptions) {
  const { letterSpacing, spaceWidth, maxWidth, textAlign, lineHeight, center } = layout
  const [parsed, setParsed] = useState<{ text: string; strokes: Vector3[][] } | null>(null)

  useEffect(() => {
    let cancelled = false
    void layoutVaraText(
      text,
      { letterSpacing, spaceWidth, maxWidth, textAlign, lineHeight, center },
      () => cancelled,
    )
      .then(strokes => {
        if (!cancelled) setParsed({ text, strokes })
      })
      .catch(console.error)

    return () => {
      cancelled = true
    }
  }, [text, letterSpacing, spaceWidth, maxWidth, textAlign, lineHeight, center])

  return parsed?.text === text ? parsed.strokes : EMPTY_STROKES
}

function createStrokeTexture(strokes: Vector3[][], lineWidth: number) {
  // Leave room for the round caps and the filtered edge of the alpha mask.
  const bounds = new Box3().setFromPoints(strokes.flat()).expandByScalar(lineWidth / 2 + 0.02)
  const { x: width, y: height } = bounds.getSize(new Vector3())
  const center = bounds.getCenter(new Vector3())
  const pixelsPerUnit = Math.min(128, 1536 / Math.max(width, height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.ceil(width * pixelsPerUnit)
  canvas.height = Math.ceil(height * pixelsPerUnit)
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Unable to paint the handwriting texture')

  ctx.fillStyle = '#000'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  const scaleX = canvas.width / width
  const scaleY = canvas.height / height
  ctx.setTransform(scaleX, 0, 0, -scaleY, -bounds.min.x * scaleX, bounds.max.y * scaleY)
  ctx.strokeStyle = '#fff'
  ctx.lineWidth = lineWidth
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'

  const texture = new CanvasTexture(canvas)
  texture.generateMipmaps = false
  texture.minFilter = LinearFilter

  let pendingPoints = 0
  let strokeIndex = 0
  let pointIndex = 0

  const advance = (points: number) => {
    if (strokeIndex === strokes.length) return false
    pendingPoints += points
    if (pendingPoints < 1) return false

    while (pendingPoints >= 1 && strokeIndex < strokes.length) {
      const stroke = strokes[strokeIndex]
      const end = Math.min(stroke.length, pointIndex + Math.floor(pendingPoints))
      const start = Math.max(0, pointIndex - 1)

      if (end > start + 1) {
        ctx.beginPath()
        ctx.moveTo(stroke[start].x, stroke[start].y)
        for (let i = start + 1; i < end; i++) ctx.lineTo(stroke[i].x, stroke[i].y)
        ctx.stroke()
      }

      pendingPoints -= end - pointIndex
      pointIndex = end
      if (pointIndex === stroke.length) {
        strokeIndex++
        pointIndex = 0
      }
    }

    texture.needsUpdate = true
    return strokeIndex === strokes.length
  }

  return { texture, width, height, center, advance }
}

type HandwrittenTextProps = Partial<VaraFontOptions> &
  JSX.IntrinsicElements['group'] & {
    children: string
    color?: string
    lineWidth?: number
    speed?: number
    animate?: boolean
    onResolve?: () => void
  }

export function HandwrittenText({
  children,
  color = 'black',
  lineWidth = 1,
  speed = 3,
  letterSpacing = 0,
  spaceWidth = 10,
  maxWidth = Infinity,
  textAlign = 'left',
  lineHeight = 1,
  center = false,
  animate = true,
  onResolve,
  scale,
  ...props
}: HandwrittenTextProps) {
  const strokes = useVaraFont(children, {
    letterSpacing,
    spaceWidth,
    maxWidth,
    textAlign,
    lineHeight,
    center,
  })
  const localLineWidth =
    lineWidth / (typeof scale === 'number' && scale !== 0 ? Math.abs(scale) : 1)
  const raster = useMemo(
    () => (strokes.length ? createStrokeTexture(strokes, localLineWidth) : null),
    [strokes, localLineWidth],
  )

  useEffect(() => () => raster?.texture.dispose(), [raster])

  useFrame((_, delta) => {
    if (raster?.advance(animate ? speed * 100 * delta : Infinity)) onResolve?.()
  })

  return (
    <group {...props} scale={scale}>
      {raster && (
        <mesh position={raster.center}>
          <planeGeometry args={[raster.width, raster.height]} />
          <meshBasicMaterial
            color={color}
            alphaMap={raster.texture}
            transparent
            depthWrite={false}
          />
        </mesh>
      )}
    </group>
  )
}
