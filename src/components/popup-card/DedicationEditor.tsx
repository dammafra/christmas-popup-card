import { MathUtils } from 'three'

import { HandwrittenText } from '@components/helpers'
import { EditorPhase, useEditor } from '@stores'
import { cardTextLayout } from '@utils'

import { CardEditorField } from './CardEditorField'

export function DedicationEditor() {
  const value = useEditor(s => s.dedication)
  const setValue = useEditor(s => s.setDedication)
  return (
    <CardEditorField
      phase={EditorPhase.DEDICATION}
      delay={1500}
      value={value}
      setValue={setValue}
      position={[1.83, 0.02, 0]}
      rotation={[MathUtils.degToRad(-90), 0, 0]}
      placeholder="Enter your dedication"
      maxLength={40}
      rows={4}
      className="w-30 px-5 text-center"
    >
      {preview => (
        <HandwrittenText {...cardTextLayout.dedication} animate={false} visible={preview}>
          {value}
        </HandwrittenText>
      )}
    </CardEditorField>
  )
}
