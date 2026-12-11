import { Bloom, DepthOfField, EffectComposer, ToneMapping } from '@react-three/postprocessing'
import { ToneMappingMode } from 'postprocessing'

export function PostProcessing() {
  return (
    <EffectComposer resolutionScale={0.5} multisampling={0}>
      <Bloom intensity={1} luminanceThreshold={2} luminanceSmoothing={0.2} />
      <DepthOfField focusDistance={0.32} focalLength={0.018} bokehScale={1} />
      <ToneMapping mode={ToneMappingMode.UNCHARTED2} />
    </EffectComposer>
  )
}
