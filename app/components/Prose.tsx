import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { ExperimentView, isExperiment, type ExperimentName } from '~/experiments'

type Mount = { el: HTMLElement; name: ExperimentName }

/**
 * Renders a post's HTML. Experiments are mounted into their `data-experiment` placeholders
 * after hydration, as portals, so they keep the router context.
 *
 * The HTML container is memoised: if it re-rendered when the portals appear, React would
 * re-apply the HTML and replace the placeholders the portals point at.
 */
export function Prose({ html, className = 'prose' }: { html: string; className?: string }) {
  const ref = useRef<HTMLDivElement>(null)
  const [mounts, setMounts] = useState<Mount[]>([])

  useEffect(() => {
    const els = ref.current?.querySelectorAll<HTMLElement>('[data-experiment]') ?? []
    setMounts(
      [...els].flatMap((el) => {
        const name = el.dataset.experiment
        return isExperiment(name) ? [{ el, name }] : []
      }),
    )
  }, [html])

  const body = useMemo(
    () => <div ref={ref} className={className} dangerouslySetInnerHTML={{ __html: html }} />,
    [html, className],
  )

  return (
    <>
      {body}
      {mounts.map(({ el, name }, i) => createPortal(<ExperimentView name={name} />, el, `${name}-${i}`))}
    </>
  )
}
