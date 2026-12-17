import { LOOKS } from './engine/looks.js'
import type { BarStep } from './engine/bar.js'

/** The full piece. */
export const HREF = 'https://negronifortuna.com'

type Step = BarStep & {
  id: keyof typeof LOOKS
  label: string
  /** Shown under the label on the rail. Write fractions as 3/4: the rail sets them diagonally. */
  amount: string
  swatch: string
  /** Seconds the step takes when the recipe plays (the stir takes as long as stirring does). */
  length: number
}

/**
 * The recipe as the painted bar makes it, the same steps as story.js in negroni: four
 * pours into the mixing glass, saline, the stir, the strain over ice, the rosemary,
 * and the toast, which fires the wall. `poured` and `pours` are what bar.js reads.
 */
export const STEPS = [
  { id: 'gin', poured: 0, pours: 0, label: 'Gunpowder gin', amount: '1 oz', swatch: '#17348f', length: 4.4 },
  { id: 'campari', poured: 1, pours: 1, label: 'Campari', amount: '3/4 oz', swatch: '#c9302a', length: 4.4 },
  { id: 'sherry', poured: 2, pours: 2, label: 'Bristol Cream', amount: '3/4 oz', swatch: '#cf8320', length: 4.4 },
  { id: 'stgermain', poured: 3, pours: 3, label: 'St-Germain', amount: '1/4 oz', swatch: '#2e8a5b', length: 4.4 },
  { id: 'saline', poured: 4, label: 'Saline', amount: '2 drops', swatch: '#9fb4d6', length: 2.8 },
  { id: 'stir', poured: 4, label: 'Stir', amount: 'over ice', swatch: '#cc2b14', length: 1.3 },
  { id: 'strain', poured: 4, label: 'Strain', amount: 'over a cube', swatch: '#b4cde4', length: 4.6 },
  { id: 'garnish', poured: 4, label: 'Garnish', amount: 'rosemary', swatch: '#2b6633', length: 2.8 },
  { id: 'toast', poured: 4, label: 'Cheers', amount: '', swatch: '#e3a62a', length: 4.5 },
] as const satisfies readonly Step[]

export const STIR = STEPS.findIndex((s) => s.id === 'stir')

/** A step's look: with the bar painted on the shelf, and without the rosette. */
export const lookFor = (step: number) => ({ ...LOOKS[STEPS[step]!.id], bar: 1, rosR: 0 })
