import { useEffect, useState } from 'react'

import { HandwrittenText } from '@components/helpers'
import { DirectionPhase, useDirection } from '@stores'
import { cardTextLayout, currentCardText } from '@utils'

export function Dedication() {
  const phase = useDirection(s => s.phase)
  const [showDedication, setShowDedication] = useState(false)

  const { dedication } = currentCardText

  useEffect(() => {
    document.title = dedication
  }, [dedication])

  useEffect(() => {
    if (phase === DirectionPhase.LOADING) return

    const timeout = setTimeout(() => setShowDedication(true), 500)
    return () => clearTimeout(timeout)
  }, [phase, setShowDedication])

  if (phase === DirectionPhase.LOADING) return

  return (
    showDedication && (
      <HandwrittenText
        {...cardTextLayout.dedication}
        speed={phase > DirectionPhase.DEDICATION ? 20 : 3}
      >
        {dedication}
      </HandwrittenText>
    )
  )
}
