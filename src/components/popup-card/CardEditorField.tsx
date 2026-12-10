import { a, useTransition } from '@react-spring/web'
import { Html } from '@react-three/drei'
import { useRef, useState, type ComponentProps, type ReactNode } from 'react'

import { TextArea } from '@components/ui'
import { fadeTransition } from '@components/ui/fade-transition'
import { useEditor, type EditorPhase } from '@stores'

type CardEditorFieldProps = Pick<ComponentProps<typeof Html>, 'position' | 'rotation'> &
  Pick<ComponentProps<typeof TextArea>, 'placeholder' | 'maxLength' | 'rows' | 'className'> & {
    phase: EditorPhase
    delay: number
    value: string
    setValue: (value: string) => void
    children: (preview: boolean) => ReactNode
  }

export function CardEditorField({
  phase,
  delay,
  value,
  setValue,
  children,
  position,
  rotation,
  ...textAreaProps
}: CardEditorFieldProps) {
  const editing = useEditor(s => s.enabled)
  const active = useEditor(s => s.enabled && s.phase === phase)
  const session = useEditor(s => s.session)
  const field = useRef<HTMLDivElement>(null)
  const [preview, setPreview] = useState(true)

  const transition = useTransition(active ? [phase] : [], {
    ...fadeTransition,
    enter: {
      ...fadeTransition.enter,
      onRest: ({ finished }) => {
        const editor = useEditor.getState()
        if (finished && editor.enabled && editor.phase === phase) {
          field.current?.querySelector('textarea')?.focus({ preventScroll: true })
        }
      },
    },
    delay: active ? delay : 0,
    onStart: () => setPreview(!active),
  })

  return (
    <>
      {transition(spring => (
        <Html
          ref={field}
          transform
          scale={0.125}
          position={position}
          rotation={rotation}
          className="scale-400"
          zIndexRange={[10, 0]}
          pointerEvents={active ? 'auto' : 'none'}
        >
          <a.div style={spring} inert={!active}>
            <TextArea
              key={session}
              {...textAreaProps}
              defaultValue={value}
              onChange={e => setValue(e.target.value)}
            />
          </a.div>
        </Html>
      ))}
      {editing && children(preview)}
    </>
  )
}
