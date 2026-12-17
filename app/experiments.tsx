import { lazy, Suspense, type ComponentType } from 'react'
import { NuqsAdapter } from 'nuqs/adapters/react-router/v7'

const LastFmStats = lazy(() => import('~/lastfm/app'))

type Experiment = {
  Component: ComponentType
  /** "page" stays within the page; "full" runs the full width of the browser. */
  width: 'page' | 'full'
}

/**
 * Interactive pieces that can sit inside a Ghost post. Put
 * `<div data-experiment="name"></div>` (optionally `data-width="full"`) in an HTML card.
 * A playground post whose slug matches a name here gets it appended automatically.
 */
export const experiments = {
  lastfm: {
    Component: () => (
      <NuqsAdapter>
        <LastFmStats />
      </NuqsAdapter>
    ),
    width: 'page',
  },
} satisfies Record<string, Experiment>

export type ExperimentName = keyof typeof experiments

export const isExperiment = (name: string | undefined): name is ExperimentName =>
  !!name && Object.hasOwn(experiments, name)

/** Placeholder HTML for an experiment, as it would appear in a Ghost HTML card. */
export const placeholder = (name: ExperimentName) =>
  `<div data-experiment="${name}" data-width="${experiments[name].width}"></div>`

export function ExperimentView({ name }: { name: ExperimentName }) {
  const { Component } = experiments[name]
  return (
    <Suspense fallback={<p className="experiment-loading">Loading…</p>}>
      <Component />
    </Suspense>
  )
}
