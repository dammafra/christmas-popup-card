import { useEffect, useRef } from 'react'
import { Vector3, type DirectionalLight } from 'three'

import { useShadowHelper } from '@hooks'
import { useEnvironmentControls } from '@utils'

import { Snow } from './Snow'

export function Environment() {
  const { helpers, ambientLightIntensity, lightIntensity, lightPosition, color } =
    useEnvironmentControls()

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

      <directionalLight
        ref={lightRef}
        color={color}
        castShadow
        intensity={lightIntensity}
        position={new Vector3().fromArray(lightPosition).multiplyScalar(0.5)}
        shadow-mapSize={[1024, 1024]}
        shadow-radius={8}
        shadow-bias={0.0001}
        shadow-normalBias={0.1}
      />

      <ambientLight intensity={ambientLightIntensity} />
      {/* <fogExp2 attach="fog" args={['black', 0.06]} /> */}

      <Snow />
    </>
  )
}
