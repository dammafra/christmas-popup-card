import { HandwrittenText } from '@components/helpers'
import { DirectionPhase, useDirection } from '@stores'
import { cardTextLayout, currentCardText } from '@utils'

export function Message() {
  const phase = useDirection(s => s.phase)
  const setPhase = useDirection(s => s.setPhase)

  const { message } = currentCardText

  return (
    phase >= DirectionPhase.MESSAGE && (
      <HandwrittenText
        {...cardTextLayout.message}
        speed={phase > DirectionPhase.MESSAGE ? 20 : 5}
        onResolve={() => setTimeout(() => setPhase(DirectionPhase.END), 3000)}
      >
        {message}
      </HandwrittenText>
    )
  )
}
