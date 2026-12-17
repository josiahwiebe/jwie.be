import type { ReactNode } from 'react'

/** Axis styling shared by the charts: mono ticks in the site's muted colour, no axis lines. */
export const axis = {
  tick: { fill: 'var(--muted)', fontSize: 11, fontFamily: 'var(--mono)' },
  tickLine: false,
  axisLine: { stroke: 'var(--rule)' },
} as const

type TooltipProps = {
  active?: boolean
  label?: string
  payload?: { value: number; payload: any }[]
}

/** Tooltip in the site's style. `render` returns the lines to show, first line emphasised. */
export function ChartTooltip({
  active,
  label,
  payload,
  render,
  image,
}: TooltipProps & {
  render: (p: { label?: string; payload: NonNullable<TooltipProps['payload']> }) => ReactNode[]
  image?: (p: NonNullable<TooltipProps['payload']>) => string | undefined
}) {
  if (!active || !payload?.length) return null
  const [first, ...rest] = render({ label, payload })
  const src = image?.(payload)
  return (
    <div className='lfm-tooltip'>
      {src && <img src={src} alt='' width={56} height={56} />}
      <strong>{first}</strong>
      {rest.map((line, i) => (
        <span key={i}>{line}</span>
      ))}
    </div>
  )
}
