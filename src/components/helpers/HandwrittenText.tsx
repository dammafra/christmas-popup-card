import { Line } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef, useState, type JSX } from 'react'
import type { Vector3 } from 'three'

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

interface HandwrittenTextContentProps {
  strokes: Vector3[][]
  color: string
  lineWidth: number
  speed: number
  animate: boolean
  onResolve?: () => void
}

function HandwrittenTextContent({
  strokes,
  color,
  lineWidth,
  speed,
  animate,
  onResolve,
}: HandwrittenTextContentProps) {
  const [progress, setProgress] = useState(animate ? 0 : 1)
  const resolvedRef = useRef(false)

  const totalPoints = useMemo(() => strokes.reduce((acc, s) => acc + s.length, 0), [strokes])

  useEffect(() => {
    if (!animate && !resolvedRef.current && totalPoints > 0) {
      resolvedRef.current = true
      onResolve?.()
    }
  }, [animate, onResolve, totalPoints])

  useFrame((_, delta) => {
    if (!animate || progress >= 1) return

    if (totalPoints > 0) {
      const increment = (speed * delta) / totalPoints
      const val = Math.min(progress + increment, 1)
      setProgress(val)

      if (val >= 1 && !resolvedRef.current) {
        resolvedRef.current = true
        onResolve?.()
      }
    }
  })

  if (!strokes.length) return null

  const pointsToDraw = Math.floor(totalPoints * progress)
  const lines: JSX.Element[] = []
  let start = 0

  for (const [index, points] of strokes.entries()) {
    const drawCount = pointsToDraw - start
    if (drawCount < 2) break

    lines.push(
      <Line
        key={index}
        points={drawCount >= points.length ? points : points.slice(0, drawCount)}
        color={color}
        lineWidth={lineWidth}
        worldUnits
      />,
    )
    start += points.length
  }

  return <>{lines}</>
}

type HandwrittenTextProps = Partial<VaraFontOptions> &
  Partial<Omit<HandwrittenTextContentProps, 'strokes'>> &
  JSX.IntrinsicElements['group'] & {
    children: string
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

  return (
    <group {...props}>
      <HandwrittenTextContent
        key={strokes.length}
        strokes={strokes}
        color={color}
        lineWidth={lineWidth}
        speed={speed * 100}
        animate={animate}
        onResolve={onResolve}
      />
    </group>
  )
}
