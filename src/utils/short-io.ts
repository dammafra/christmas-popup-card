import { cardQuery } from './card-text'
import type { CardVariant } from './card-variant'

const cache = new Map<string, string>()

export async function shareCard(
  card: CardVariant,
  dedication: string,
  message: string,
  debug?: boolean,
) {
  const url = await generateURL(card, dedication, message, debug)
  const toShare = { text: url }

  navigator.clipboard.writeText(url).catch(console.error)

  if (navigator.canShare?.(toShare)) {
    await navigator.share(toShare).catch(console.error)
  }
}

function generateURL(card: CardVariant, dedication: string, message: string, debug?: boolean) {
  const originalURL = `${location.protocol}//${location.host}?${cardQuery({ card, dedication, message })}`

  if (debug) return originalURL
  const cached = cache.get(originalURL)
  if (cached) return cached

  const options = {
    method: 'POST',
    headers: {
      accept: 'application/json',
      'content-type': 'application/json',
      // shortcut: public key lets anyone create links on dammafra.short.gy, move it to a server function if abused
      Authorization: 'pk_ZdHFlp5JbkSMUG1Q',
    },
    body: JSON.stringify({
      skipQS: false,
      archived: false,
      originalURL,
      title: dedication,
      domain: 'dammafra.short.gy',
    }),
  }

  return fetch('https://api.short.io/links/public', options)
    .then(res => (res.ok ? res.json() : Promise.reject(new Error(`short.io ${res.status}`))))
    .then(({ secureShortURL }) => {
      if (!secureShortURL) throw new Error('short.io returned no link')
      cache.set(originalURL, secureShortURL)
      return secureShortURL as string
    })
    .catch(err => {
      console.error(err)
      return originalURL
    })
}
