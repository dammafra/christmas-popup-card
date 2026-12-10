import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'

import { quickLookTemplateURL, type ReceivedCardText } from '@utils'

import { Button } from './Button'

// Quick Look requires an image child even when the button displays only text.
const transparentThumbnail =
  'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7'

export function QuickLookCardAR({
  cardText,
  target,
}: {
  cardText: ReceivedCardText
  target: HTMLElement | null
}) {
  const { dedication, message } = cardText
  const [personalHref, setPersonalHref] = useState<string>()

  useEffect(() => {
    const controller = new AbortController()
    let objectURL: string | undefined
    void import('../ar/card-quick-look')
      .then(({ makePersonalizedUSDZ }) =>
        makePersonalizedUSDZ(quickLookTemplateURL, { dedication, message }, controller.signal),
      )
      .then(blob => {
        if (controller.signal.aborted) return
        objectURL = URL.createObjectURL(blob)
        setPersonalHref(objectURL)
      })
      .catch(error => {
        if (!controller.signal.aborted) console.error('Unable to prepare Quick Look', error)
      })

    return () => {
      controller.abort()
      if (objectURL) URL.revokeObjectURL(objectURL)
    }
  }, [dedication, message])

  if (!target || !personalHref) return null

  // Give Safari a fresh filename when handing the generated file to Quick Look.
  const filename = `tree-popup-card-${personalHref.slice(personalHref.lastIndexOf('/') + 1)}.usdz`

  return createPortal(
    <Button
      href={personalHref}
      download={filename}
      rel="ar"
      aria-label="AR"
      className="after:content-[attr(aria-label)]"
    >
      <img src={transparentThumbnail} alt="" className="sr-only" />
    </Button>,
    target,
  )
}
