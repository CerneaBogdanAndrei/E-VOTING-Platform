// Tema site-ului: automat (după sistem), luminos sau întunecat. Alegerea rămâne în acest browser.
// index.html pune tema pe <html data-theme> înainte de prima afișare; aici se schimbă din bara de sus.

import { useEffect, useState } from 'react'

export type ThemePref = 'system' | 'light' | 'dark'

const KEY = 'evoting.tema'
const ORDER: ThemePref[] = ['system', 'light', 'dark']

export const themeLabel: Record<ThemePref, string> = { system: 'automată', light: 'luminoasă', dark: 'întunecată' }

const systemDark = () => typeof matchMedia === 'function' && matchMedia('(prefers-color-scheme: dark)').matches

function readPref(): ThemePref {
  try {
    const v = localStorage.getItem(KEY)
    return v === 'light' || v === 'dark' ? v : 'system'
  } catch {
    return 'system'
  }
}

function apply(pref: ThemePref) {
  const dark = pref === 'dark' || (pref === 'system' && systemDark())
  document.documentElement.dataset.theme = dark ? 'dark' : 'light'
}

/** Tema aleasă și trecerea la următoarea (automată → luminoasă → întunecată). */
export function useTheme() {
  const [pref, setPref] = useState<ThemePref>(readPref)

  useEffect(() => {
    apply(pref)
    try {
      if (pref === 'system') localStorage.removeItem(KEY)
      else localStorage.setItem(KEY, pref)
    } catch {
      // stocare blocată: tema ține până la reîncărcare
    }
    if (pref !== 'system' || typeof matchMedia !== 'function') return
    // pe „automat”, pagina urmează sistemul și când acesta se schimbă (de exemplu seara)
    const mq = matchMedia('(prefers-color-scheme: dark)')
    const onChange = () => apply('system')
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [pref])

  const next = () => setPref((p) => ORDER[(ORDER.indexOf(p) + 1) % ORDER.length])
  return { pref, next }
}
