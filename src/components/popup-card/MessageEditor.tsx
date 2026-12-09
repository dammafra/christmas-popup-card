import { MathUtils } from 'three'

import { HandwrittenText } from '@components/helpers'
import { EditorPhase, useEditor } from '@stores'

import { CardEditorField } from './CardEditorField'

export function MessageEditor() {
  const value = useEditor(s => s.message)
  const setValue = useEditor(s => s.setMessage)

  return (
    <CardEditorField
      phase={EditorPhase.MESSAGE}
      delay={2500}
      value={value}
      setValue={setValue}
      position={[2.45, -0.02, -0.1]}
      rotation={[MathUtils.degToRad(90), 0, MathUtils.degToRad(180)]}
      placeholder="Enter your message"
      maxLength={400}
      rows={21}
      className="w-40 px-2"
    >
      {preview => (
        <HandwrittenText
          position={[3.4, -0.02, -2.25]}
          rotation={[MathUtils.degToRad(90), 0, MathUtils.degToRad(180)]}
          lineWidth={0.015}
          scale={0.2}
          maxWidth={10}
          animate={false}
          visible={preview}
        >
          {value}
        </HandwrittenText>
      )}
    </CardEditorField>
  )
}
