import { useState } from 'react'

/** A number to type. What's half typed stays in the field, and only whole, allowed numbers get out. */
export function NumberField({
  value,
  min,
  max,
  unit,
  onFocus,
  onChange,
}: {
  value: number
  min: number
  max: number
  unit: string
  onFocus?: () => void
  /** `fresh` is true for the first change since the field was entered, so typing is one step to undo. */
  onChange: (value: number, fresh: boolean) => void
}) {
  const [typed, setTyped] = useState<string | null>(null)
  return (
    <span className="sun-unit">
      <input
        type="number"
        inputMode="decimal"
        min={min}
        max={max}
        step="any"
        value={typed ?? String(Number(value.toFixed(1)))}
        onFocus={onFocus}
        onBlur={() => setTyped(null)}
        onChange={(e) => {
          setTyped(e.target.value)
          const next = e.target.valueAsNumber
          if (next >= min && next <= max) onChange(next, typed === null)
        }}
      />{' '}
      {unit}
    </span>
  )
}
