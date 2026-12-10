import { currentCardText } from '@utils'

import { AndroidCardAR } from './AndroidCardAR'
import { QuickLookCardAR } from './QuickLookCardAR'

export function CardARLink({ target }: { target: HTMLElement | null }) {
  const { userAgent, maxTouchPoints } = navigator
  const android = /Android/i.test(userAgent)
  const appleMobile =
    /iPhone|iPad|iPod/i.test(userAgent) || (/Macintosh/i.test(userAgent) && maxTouchPoints > 1)
  const quickLook = appleMobile && document.createElement('a').relList.supports('ar')

  if (quickLook) return <QuickLookCardAR cardText={currentCardText} target={target} />

  return android ? <AndroidCardAR cardText={currentCardText} target={target} /> : null
}
