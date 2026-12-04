// Aspectul aplicației: două palete (zi și noapte), fontul și felul în care componentele își iau stilurile.
//
// Ideea vizuală: cerneală pe hârtie. Fundalul e „hârtia”, foile albe țin conținutul, iar albastrul e tușul
// ștampilei de vot. Noaptea, hârtia devine un albastru foarte închis, nu negru, iar tușul se luminează ca
// să rămână lizibil. Alegerea (automat după telefon, luminos sau întunecat) se păstrează pe telefon.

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
  /** Textul de pe tuș (butoane, cardul „Poți vota acum”). */
  onAccent: string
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
  bg: '#0c1120',
  surface: '#151b2c',
  surface2: '#1b2235',
  ink: '#e9ecf5',
  ink2: '#c2c8d6',
  muted: '#8c95aa',
  line: '#252d42',
  line2: '#36405a',
  accent: '#4a6ef5',
  accent2: '#a3b8ff',
  accentSoft: '#1a2550',
  accentLine: '#2c3d78',
  onAccent: '#ffffff',
  ok: '#4cca91',
  okSoft: '#10271f',
  okLine: '#1f4a39',
  bad: '#ff7b86',
  badSoft: '#2e1519',
  badLine: '#5a2630',
  warn: '#f1b55c',
  warnSoft: '#2b2110',
  warnLine: '#57421d',
  code: '#070b16',
  codeLine: '#2c3a63',
  codeInk: '#cfdafd',
  codeMuted: '#7083c2',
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

const PREF_KEY = 'evote.appearance'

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
