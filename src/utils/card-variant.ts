import type { Mesh, MeshStandardMaterial } from 'three'

import { cardModelURL, sleighModelURL } from './card-assets'
import { receivedCardQuery } from './card-text'

export type CardLight = {
  matches: (mesh: Mesh, material: MeshStandardMaterial) => boolean
  color?: string
  toneMapped?: boolean
  intensity: (time: number, level: number, on: boolean) => number
}

type CardProfile = {
  url: string
  fileName: string
  glow: { color: string; opacity: number }
  environment: {
    ambientLightIntensity: number
    lightIntensity: number
    lightPosition: [number, number, number]
    color: string
  }
  lights: readonly CardLight[]
}

export const cardProfiles = {
  tree: {
    url: cardModelURL,
    fileName: 'tree-popup-card',
    glow: { color: '#e17100', opacity: 0.8 },
    environment: {
      ambientLightIntensity: 1,
      lightIntensity: 10,
      lightPosition: [-8, 10, -6],
      color: '#FFB36A',
    },
    lights: [
      {
        matches: (mesh, material) => mesh.name.includes('tree') && material.emissiveMap !== null,
        color: 'gold',
        toneMapped: false,
        intensity: (_time, level) => level * 5,
      },
    ],
  },
  sleigh: {
    url: sleighModelURL,
    fileName: 'santa-sleigh',
    glow: { color: '#4389e0', opacity: 0.8 },
    environment: {
      ambientLightIntensity: 1.65,
      lightIntensity: 3.2,
      lightPosition: [-4, 10, 7],
      color: '#F5F7FF',
    },
    lights: [
      {
        matches: (_mesh, material) => material.name === 'Ruby nose',
        intensity: (time, _level, on) => {
          const pulse = (1 + Math.cos(time * 2 * Math.PI)) / 2
          return on ? 0.2 + 5.3 * pulse ** 2 : 0.2
        },
      },
      {
        matches: (_mesh, material) =>
          material.name === 'Lantern • warm center' || material.name === 'Lantern • amber glass',
        intensity: (time, level, on) => {
          const flicker = Math.sin(time * 11) * Math.sin(time * 4.3)
          return on ? 3 + 1.5 * level + 0.6 * flicker : 2
        },
      },
    ],
  },
} satisfies Record<string, CardProfile>

export type CardVariant = keyof typeof cardProfiles
export const cardVariants = Object.keys(cardProfiles) as CardVariant[]

// Links shared before card variants existed carry no `card` field: they were all trees.
const receivedCard = receivedCardQuery?.card
export const receivedCardVariant: CardVariant =
  cardVariants.find(variant => variant === receivedCard) ?? 'tree'
