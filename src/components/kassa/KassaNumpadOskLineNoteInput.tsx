'use client'

import { useEffect, useLayoutEffect, useRef } from 'react'
import { flushSync } from 'react-dom'
import { KASSA_OSK_PROGRAMMATIC_INPUT_EVENT } from '@/lib/dom-input-value'
import { seedKassaOskControlledFieldEditState } from '@/lib/kassa-azerty-osk'

export function KassaNumpadOskLineNoteInput({
  value,
  onValueChange,
  className,
  placeholder,
  maxLength = 120,
}: {
  value: string
  onValueChange: (next: string) => void
  className: string
  placeholder: string
  maxLength?: number
}) {
  const inputRef = useRef<HTMLInputElement>(null)

  useLayoutEffect(() => {
    const el = inputRef.current
    if (!el) return
    const caret = Math.min(el.selectionStart ?? value.length, value.length)
    seedKassaOskControlledFieldEditState(el, value, caret)
  }, [value])

  useEffect(() => {
    const el = inputRef.current
    if (!el) return
    const onProgrammaticInput = (e: Event) => {
      const detail = (e as CustomEvent<{ value?: string }>).detail
      const next = detail?.value
      if (typeof next !== 'string') return
      flushSync(() => onValueChange(next))
      seedKassaOskControlledFieldEditState(el, next, next.length)
    }
    el.addEventListener(KASSA_OSK_PROGRAMMATIC_INPUT_EVENT, onProgrammaticInput)
    return () => el.removeEventListener(KASSA_OSK_PROGRAMMATIC_INPUT_EVENT, onProgrammaticInput)
  }, [onValueChange])

  return (
    <input
      ref={inputRef}
      type="text"
      data-testid="kassa-numpad-line-note"
      data-kassa-osk-line-note="true"
      value={value}
      maxLength={maxLength}
      onChange={(e) => {
        const next = e.target.value
        onValueChange(next)
        seedKassaOskControlledFieldEditState(e.target, next, e.target.selectionStart ?? next.length)
      }}
      onFocus={(e) => {
        const el = e.currentTarget
        const caret = Math.min(el.selectionStart ?? value.length, value.length)
        seedKassaOskControlledFieldEditState(el, value, caret)
      }}
      placeholder={placeholder}
      className={className}
    />
  )
}

