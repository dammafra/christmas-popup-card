import { a, animated } from '@react-spring/web'
import clsx from 'clsx'
import type { JSX } from 'react'

export const Button = animated(
  ({
    children,
    className,
    disabled,
    ...props
  }: JSX.IntrinsicElements['button'] & JSX.IntrinsicElements['a']) => {
    const TagName = props.href ? a.a : a.button

    return (
      <TagName
        className={clsx(
          'button-frame pointer-events-auto relative flex min-h-12 min-w-24 cursor-pointer items-center justify-center gap-2 px-2 text-center transition-[background] hover:bg-white/20 active:bg-white/20',
          disabled && 'pointer-events-none opacity-50',
          className,
        )}
        disabled={disabled}
        {...props}
      >
        {children}
      </TagName>
    )
  },
)
