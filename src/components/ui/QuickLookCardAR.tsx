import { useTransition } from '@react-spring/web'

import { usePrepared } from '@hooks'
import { cardProfiles, currentCardText, receivedCardVariant } from '@utils'

import { Button } from './Button'
import { fadeTransition } from './fade-transition'

// Quick Look requires an image child even when the button displays only text.
const transparentThumbnail =
  'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7'

async function prepareUSDZ(signal: AbortSignal) {
  const { makePersonalizedUSDZ } = await import('../ar/card-quick-look')
  const blob = await makePersonalizedUSDZ(receivedCardVariant, currentCardText, signal)
  return URL.createObjectURL(blob)
}

export function QuickLookCardAR() {
  const [href] = usePrepared(prepareUSDZ, URL.revokeObjectURL)
  const transition = useTransition(href ? [href] : [], fadeTransition)

  return transition((spring, item) => (
    <Button
      href={item}
      download={`${cardProfiles[receivedCardVariant].fileName}-${item.slice(item.lastIndexOf('/') + 1)}.usdz`}
      rel="ar"
      aria-label="AR"
      className="after:content-[attr(aria-label)]"
      inert={item !== href}
      style={spring}
    >
      <img src={transparentThumbnail} alt="" className="sr-only" />
    </Button>
  ))
}
