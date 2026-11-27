import { useControls } from 'leva'

import { useDebug } from '@hooks'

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
  return useControls(
    'environment',
    {
      helpers: false,
      ambientLightIntensity: {
        value: 1,
        min: 0,
        max: 20,
        step: 0.01,
        label: 'ambient intensity',
      },
      lightIntensity: {
        value: 10,
        min: 0,
        max: 20,
        step: 0.01,
        label: 'light intensity',
      },
      lightPosition: {
        value: [-8, 10, -6],
        min: 0,
        max: 20,
        step: 0.01,
        label: 'light position',
      },
      color: '#FFB36A',
    },
    { collapsed: true },
  )
}
