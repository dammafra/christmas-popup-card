import { a, useSpring } from '@react-spring/three'
import { useEffect, useRef } from 'react'
import { type DirectionalLight } from 'three'

import { useShadowHelper } from '@hooks'
import { useEnvironmentControls } from '@utils'

import { Snow } from './Snow'

export function Environment() {
  const { helpers, ambientLightIntensity, lightIntensity, lightPosition, color } =
    useEnvironmentControls()
  const lighting = useSpring({
    ambientLightIntensity,
    lightIntensity,
    color,
    x: lightPosition[0] * 0.5,
    y: lightPosition[1] * 0.5,
    z: lightPosition[2] * 0.5,
    config: { duration: 850 },
  })

  const lightRef = useRef<DirectionalLight>(null)
  const helperRef = useShadowHelper(lightRef)

  useEffect(() => {
    if (!helperRef.current) return
    helperRef.current.visible = helpers
  }, [helpers, helperRef])

  return (
    <>
      {/* <SpotLight
        color={color}
        castShadow={false}
        position={lightPosition}
        distance={30}
        attenuation={20}
        radiusTop={2}
        radiusBottom={5}
        volumetric
        opacity={0.7}
      /> */}

      <a.directionalLight
        ref={lightRef}
        color={lighting.color}
        castShadow
        intensity={lighting.lightIntensity}
        position-x={lighting.x}
        position-y={lighting.y}
        position-z={lighting.z}
        shadow-mapSize={[1024, 1024]}
        shadow-radius={8}
        shadow-bias={0.0001}
        shadow-normalBias={0.1}
      />

      <a.ambientLight intensity={lighting.ambientLightIntensity} />
      {/* <fogExp2 attach="fog" args={['black', 0.06]} /> */}

      <Snow />
    </>
  )
}
