// Aspectul aplicației: două palete (zi și noapte), fontul și felul în care componentele își iau stilurile.
//
// Ideea vizuală: cerneală pe hârtie. Fundalul e „hârtia”, foile albe țin conținutul, iar albastrul e tușul
// ștampilei de vot. Noaptea, după standardul Material Design (Google): fundal gri foarte închis neutru (#121212),
// foi mai deschise cu cât sunt mai „ridicate”, tușul desaturat (tonul „200” al albastrului), cu text închis pe el,
// și albastrul saturat al mărcii doar pe cardul „Poți vota acum”. Alegerea (automat după telefon, luminos sau
// întunecat) se păstrează pe telefon.

import { APPEARANCE_KEY } from './keys'
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react'
import { StyleSheet, useColorScheme } from 'react-native'
import { secure } from './storage'

export interface Palette {
  /** Hârtia: fundalul ecranelor. */
  bg: string
  /** Foile: cardurile, listele, buletinul. */
  surface: string
  surface2: string
  /** Cerneala: textul principal, apoi cel secundar și cel discret. */
  ink: string
  ink2: string
  muted: string
  /** Liniile subțiri dintre rânduri și marginile foilor. */
  line: string
  line2: string
  /** Tușul: butoanele, ștampila, scrutinul de votat acum. `accent2`: textul și legăturile în tuș. */
  accent: string
  accent2: string
  accentSoft: string
  accentLine: string
  /** Textul de pe tuș (butoane). */
  onAccent: string
  /** Albastrul saturat al mărcii (cardul „Poți vota acum”), la fel ziua și noaptea, și textul de pe el. */
  brand: string
  onBrand: string
  /** Sigiliul: verificat, votat. */
  ok: string
  okSoft: string
  okLine: string
  bad: string
  badSoft: string
  badLine: string
  warn: string
  warnSoft: string
  warnLine: string
  /** Panoul cu criptotexte („Ce primește serverul”) și codurile. */
  code: string
  codeLine: string
  codeInk: string
  codeMuted: string
  /** Umbra foilor ridicate (doar unde contează: ștampila, cardul de votat). */
  shadow: string
}

export const light: Palette = {
  bg: '#f1f2f5',
  surface: '#ffffff',
  surface2: '#f6f7f9',
  ink: '#131a2b',
  ink2: '#3a4357',
  muted: '#677086',
  line: '#e1e4ea',
  line2: '#c8cdd8',
  accent: '#2b59e8',
  accent2: '#1d42c2',
  accentSoft: '#ebf0ff',
  accentLine: '#cdd9fc',
  onAccent: '#ffffff',
  brand: '#2b59e8',
  onBrand: '#ffffff',
  ok: '#0d8a5d',
  okSoft: '#e5f5ed',
  okLine: '#b9e3cf',
  bad: '#c4323f',
  badSoft: '#fdeef0',
  badLine: '#f3c3c8',
  warn: '#9a5a00',
  warnSoft: '#fff4e0',
  warnLine: '#f2d6a2',
  code: '#111a33',
  codeLine: '#111a33',
  codeInk: '#dbe4ff',
  codeMuted: '#8a9cd6',
  shadow: '#1a2b6b',
}

export const dark: Palette = {
  bg: '#121212',
  surface: '#1e1e1e',
  surface2: '#252525',
  ink: '#e1e1e1',
  ink2: '#c7c7c7',
  muted: '#a0a0a0',
  line: '#393939',
  line2: '#4b4b4b',
  accent: '#a0b4f5',
  accent2: '#aec0f6',
  accentSoft: '#333640',
  accentLine: '#4f5770',
  onAccent: '#121212',
  brand: '#2b59e8',
  onBrand: '#ffffff',
  ok: '#8fd3a9',
  okSoft: '#2d3630',
  okLine: '#42584a',
  bad: '#cf6679',
  badSoft: '#37282b',
  badLine: '#5e383f',
  warn: '#ffcc80',
  warnSoft: '#39332a',
  warnLine: '#62523b',
  code: '#161616',
  codeLine: '#393939',
  codeInk: '#e1e1e1',
  codeMuted: '#a0b4f5',
  shadow: '#000000',
}

/** Rotunjirea foilor; buletinul de vot are colțuri aproape drepte, ca pe hârtie. */
export const radius = 16
export const ballotRadius = 4

/**
 * Fontul: Atkinson Hyperlegible Next, desenat de Braille Institute pentru cititorii cu vedere slabă (literele
 * care se confundă ușor, ca I, l și 1 sau O și 0, sunt clar diferite), și varianta lui monospațiată, pentru
 * hash-uri și criptotexte. Fiecare greutate e un fișier separat (`assets/fonts`, licența OFL).
 */
export const fontFiles = {
  'Atkinson-Regular': require('../../assets/fonts/AtkinsonHyperlegibleNext_400Regular.ttf'),
  'Atkinson-Medium': require('../../assets/fonts/AtkinsonHyperlegibleNext_500Medium.ttf'),
  'Atkinson-SemiBold': require('../../assets/fonts/AtkinsonHyperlegibleNext_600SemiBold.ttf'),
  'Atkinson-Bold': require('../../assets/fonts/AtkinsonHyperlegibleNext_700Bold.ttf'),
  'Atkinson-ExtraBold': require('../../assets/fonts/AtkinsonHyperlegibleNext_800ExtraBold.ttf'),
  'AtkinsonMono-Regular': require('../../assets/fonts/AtkinsonHyperlegibleMono_400Regular.ttf'),
  'AtkinsonMono-Bold': require('../../assets/fonts/AtkinsonHyperlegibleMono_700Bold.ttf'),
}

/** Greutatea cerută în stil → fișierul de font (pe Android, greutatea nu se poate „sintetiza” dintr-un fișier). */
export function fontFamilyFor(weight: string | number | undefined, monospace: boolean): string {
  const w = Number(weight === 'bold' ? 700 : weight === 'normal' || weight === undefined ? 400 : weight)
  if (monospace) return w >= 600 ? 'AtkinsonMono-Bold' : 'AtkinsonMono-Regular'
  if (w >= 800) return 'Atkinson-ExtraBold'
  if (w >= 700) return 'Atkinson-Bold'
  if (w >= 600) return 'Atkinson-SemiBold'
  if (w >= 500) return 'Atkinson-Medium'
  return 'Atkinson-Regular'
}

/** Marchează un text ca monospațiat (codul de urmărire, CNP-ul, criptotextele). */
export const mono = { fontFamily: 'monospace' as const }

export type AppearancePref = 'system' | 'light' | 'dark'
export type Scheme = 'light' | 'dark'

/** Ce paletă se folosește: cea aleasă în aplicație sau, pe „automat”, cea a telefonului. */
export const resolveScheme = (pref: AppearancePref, system: string | null | undefined): Scheme =>
  pref === 'system' ? (system === 'dark' ? 'dark' : 'light') : pref

const PREF_KEY = APPEARANCE_KEY

interface ThemeValue {
  colors: Palette
  scheme: Scheme
  pref: AppearancePref
  setPref: (pref: AppearancePref) => void
}

const ThemeContext = createContext<ThemeValue>({ colors: light, scheme: 'light', pref: 'system', setPref: () => undefined })

const readPref = (): AppearancePref => {
  const v = secure.getSync(PREF_KEY)
  return v === 'light' || v === 'dark' ? v : 'system'
}

/** Tema întregii aplicații; `initialPref` doar pentru teste. */
export function ThemeProvider({ children, initialPref }: { children: ReactNode; initialPref?: AppearancePref }) {
  const system = useColorScheme()
  const [pref, setPrefState] = useState<AppearancePref>(() => initialPref ?? readPref())
  const setPref = useCallback((next: AppearancePref) => {
    setPrefState(next)
    secure.setSync(PREF_KEY, next)
  }, [])
  const scheme = resolveScheme(pref, system)
  const value = useMemo(() => ({ colors: scheme === 'dark' ? dark : light, scheme, pref, setPref }), [scheme, pref, setPref])
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
}

export const useTheme = () => useContext(ThemeContext)

/**
 * Stilurile unei componente, în funcție de paletă: `const useStyles = makeStyles((colors) => ({ ... }))`, apoi
 * `const styles = useStyles()` în componentă. Pentru fiecare paletă, stilurile se creează o singură dată.
 */
export function makeStyles<T extends StyleSheet.NamedStyles<T>>(factory: (colors: Palette) => T): () => T {
  const cache = new Map<Palette, T>()
  return function useStyles() {
    const { colors } = useContext(ThemeContext)
    let styles = cache.get(colors)
    if (!styles) {
      styles = StyleSheet.create(factory(colors))
      cache.set(colors, styles)
    }
    return styles
  }
}
