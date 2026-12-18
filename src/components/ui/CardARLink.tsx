import { createPortal } from 'react-dom'

import { AndroidCardAR } from './AndroidCardAR'
import { QuickLookCardAR } from './QuickLookCardAR'

const { userAgent, maxTouchPoints } = navigator
const android = /Android/i.test(userAgent)
const appleMobile =
  /iPhone|iPad|iPod/i.test(userAgent) || (/Macintosh/i.test(userAgent) && maxTouchPoints > 1)
const quickLook = appleMobile && document.createElement('a').relList.supports('ar')

export function CardARLink({ target }: { target: HTMLElement | null }) {
  if (!target) return null
  if (quickLook) return createPortal(<QuickLookCardAR />, target)
  return android ? createPortal(<AndroidCardAR />, target) : null
}
