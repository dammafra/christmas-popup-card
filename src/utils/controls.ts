import { useControls } from 'leva'

import { useDebug } from '@hooks'

import { cardProfile } from './card-variant'

export function useHelpersControls() {
  const debug = useDebug()

  return useControls(
    'helpers',
    {
      axes: false,
      grid: false,
      gizmo: debug,
      perf: debug,
    },
    { order: 3, collapsed: true },
  )
}

export function useEnvironmentControls() {
  const lighting = cardProfile.environment

  return useControls(
    'environment',
    {
      helpers: false,
      ambientLightIntensity: {
        value: lighting.ambientLightIntensity,
        min: 0,
        max: 20,
        step: 0.01,
        label: 'ambient intensity',
      },
      lightIntensity: {
        value: lighting.lightIntensity,
        min: 0,
        max: 20,
        step: 0.01,
        label: 'light intensity',
      },
      lightPosition: {
        value: lighting.lightPosition,
        min: 0,
        max: 20,
        step: 0.01,
        label: 'light position',
      },
      color: lighting.color,
    },
    { collapsed: true },
  )
}
