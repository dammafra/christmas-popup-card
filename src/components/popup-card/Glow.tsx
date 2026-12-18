import { a, useSpring } from '@react-spring/three'
import { Billboard, GradientTexture, GradientType } from '@react-three/drei'

interface GlowProps {
  show: boolean
  color: string
  opacity: number
}

export function Glow({ show, color, opacity }: GlowProps) {
  const spring = useSpring({ opacity: show ? opacity : 0 })

  return (
    <Billboard>
      <mesh position-y={2} position-z={-5} scale={5}>
        <circleGeometry />
        <a.meshBasicMaterial transparent opacity={spring.opacity}>
          <GradientTexture
            stops={[0, 1]}
            colors={[color, 'black']}
            size={512}
            width={512}
            type={GradientType.Radial}
            innerCircleRadius={0}
            outerCircleRadius={200}
          />
        </a.meshBasicMaterial>
      </mesh>
    </Billboard>
  )
}
