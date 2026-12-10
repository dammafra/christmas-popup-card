import { config } from '@react-spring/web'

export const fadeTransition = {
  from: { opacity: 0 },
  enter: { opacity: 1 },
  leave: { opacity: 0 },
  config: config.molasses,
}
