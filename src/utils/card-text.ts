import type { CardVariant } from './card-variant'
import { randomOneOf } from './random'
import { safeDecode } from './safe-decode'
import type { VaraFontOptions } from './vara-text'

export interface ReceivedCardText {
  dedication: string
  message: string
}

const DEDICATIONS = [
  'To the one reading this',
  'To whoever this reaches',
  'To anyone who finds this message',
  'To you',
]

const MESSAGES = [
  'Wishing you a joyful Christmas and a New Year filled with peace and happiness.',
  'May this holiday season be filled with laughter, love and cherished moments with loved ones.',
  'Sending you heartfelt wishes for a Merry Christmas and a wonderful New Year.',
  'May this festive season bring you joy, love, and unforgettable memories.',
  'Warmest wishes for a Christmas full of cheer and a bright New Year ahead.',
  'Hoping your holidays are filled with happiness, relaxation, and good company.',
  'Wishing you all the magic of Christmas and the hope of a prosperous New Year.',
  'May the spirit of the season fill your heart with peace and happiness throughout the year.',
  'Sending love and best wishes for a festive Christmas and a successful New Year.',
  'May your holidays sparkle with joy and your New Year be full of exciting opportunities.',
]

function decodeText(value: unknown) {
  if (typeof value !== 'string') return ''
  try {
    return decodeURIComponent(value).trim()
  } catch {
    return value.trim()
  }
}

export function cardQuery({ card, dedication, message }: ReceivedCardText & { card: CardVariant }) {
  return btoa(
    JSON.stringify({
      card,
      dedication: encodeURIComponent(dedication),
      message: encodeURIComponent(message),
    }),
  )
}

function readCardQuery(search: string) {
  // Apps like Facebook append their own parameters (&fbclid=…) after the card data.
  return safeDecode<Partial<Record<keyof ReceivedCardText | 'card', unknown>> | null>(
    search.slice(1).split('&')[0],
    null,
  )
}

if (import.meta.env.DEV) {
  const sample = { card: 'sleigh', dedication: "Papa' & co", message: '100% joy\n+/=?' } as const
  const decoded = readCardQuery(`?${cardQuery(sample)}&fbclid=x`)
  console.assert(
    decoded?.card === sample.card &&
      decodeText(decoded?.dedication) === sample.dedication &&
      decodeText(decoded?.message) === sample.message,
    'Card link round trip failed',
  )
}

export const receivedCardQuery = readCardQuery(location.search)

export const currentCardText: ReceivedCardText = {
  dedication:
    decodeText(receivedCardQuery?.dedication ?? import.meta.env.VITE_DEDICATION) ||
    randomOneOf(DEDICATIONS),
  message:
    decodeText(receivedCardQuery?.message ?? import.meta.env.VITE_MESSAGE) ||
    randomOneOf(MESSAGES) + '\n\nFrom dammafra.',
}

interface CardPageLayout extends Partial<VaraFontOptions> {
  position: [number, number, number]
  rotation: [number, number, number]
  lineWidth: number
  scale: number
}

export const cardTextLayout = {
  dedication: {
    position: [1.83, 0.02, 0],
    rotation: [-Math.PI / 2, 0, 0],
    lineWidth: 0.01,
    scale: 0.2,
    maxWidth: 6,
    textAlign: 'center',
    center: true,
  },
  message: {
    position: [3.4, -0.02, -2.25],
    rotation: [Math.PI / 2, 0, Math.PI],
    lineWidth: 0.015,
    scale: 0.2,
    maxWidth: 10,
  },
} satisfies Record<keyof ReceivedCardText, CardPageLayout>
