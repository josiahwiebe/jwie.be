import { useEffect, useState } from 'react'

type Theme = 'light' | 'dark' | 'system'
const OPTIONS = [
  ['light', 'Light'],
  ['dark', 'Dark'],
  ['system', 'Auto'],
] as const satisfies readonly (readonly [Theme, string])[]

/**
 * Runs in <head> before paint so a saved theme never flashes. Keep in sync with `apply`.
 */
export const themeScript = `try{var t=localStorage.getItem('theme');if(t==='light'||t==='dark')document.documentElement.dataset.theme=t}catch(e){}`

function apply(theme: Theme) {
  const root = document.documentElement
  try {
    if (theme === 'system') {
      delete root.dataset.theme
      localStorage.removeItem('theme')
    } else {
      root.dataset.theme = theme
      localStorage.setItem('theme', theme)
    }
  } catch {
    // storage can be unavailable; the choice still applies to this page
  }
}

/** Light / Dark / Auto. "Auto" follows the operating system. */
export function ThemeSwitch() {
  const [theme, setTheme] = useState<Theme>('system')

  useEffect(() => {
    const saved = document.documentElement.dataset.theme
    if (saved === 'light' || saved === 'dark') setTheme(saved)
  }, [])

  return (
    <span className="theme" role="group" aria-label="Colour theme">
      {OPTIONS.map(([value, label]) => (
        <button
          key={value}
          type="button"
          aria-pressed={theme === value}
          onClick={() => {
            apply(value)
            setTheme(value)
          }}
        >
          {label}
        </button>
      ))}
    </span>
  )
}
