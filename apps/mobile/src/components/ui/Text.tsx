// Textul aplicației: fontul Atkinson Hyperlegible, cu fișierul potrivit greutății cerute în stil
// (`fontWeight: '700'` → Atkinson-Bold), și varianta monospațiată pentru `mono`. Pe Android, un font încărcat
// din fișier nu are greutăți „sintetizate”, deci fiecare greutate își alege fișierul ei.

import { createContext, forwardRef, useContext } from 'react'
import { StyleSheet, Text as RNText, TextInput as RNTextInput, type TextInputProps, type TextProps } from 'react-native'
import { fontFamilyFor, useTheme } from '../../lib/theme'

/**
 * Textul mărit din setările telefonului (Afișaj → Dimensiunea fontului) se aplică peste tot, până la de două ori
 * mărimea obișnuită: destul pentru cine vede greu, fără ca butoanele și rândurile să iasă din ecran. Cifrele din
 * cercurile mici (pașii) cresc mai puțin (`SMALL_TEXT_SCALE`), ca să rămână în cerc.
 */
export const MAX_TEXT_SCALE = 2
export const SMALL_TEXT_SCALE = 1.3

/** Un text din interiorul altui text moștenește culoarea și fontul, dacă nu cere altele. */
const InsideText = createContext(false)

function fontOf(style: TextProps['style']) {
  const flat = StyleSheet.flatten(style) ?? {}
  return {
    explicit: flat.fontWeight !== undefined || flat.fontFamily !== undefined,
    font: { fontFamily: fontFamilyFor(flat.fontWeight, flat.fontFamily === 'monospace'), fontWeight: 'normal' as const },
  }
}

export function Text({ style, children, maxFontSizeMultiplier = MAX_TEXT_SCALE, ...rest }: TextProps) {
  const nested = useContext(InsideText)
  const { colors } = useTheme()
  const { explicit, font } = fontOf(style)
  return (
    // culoarea implicită e cerneala paletei curente (fără ea, textul ar rămâne negru noaptea)
    <RNText {...rest} maxFontSizeMultiplier={maxFontSizeMultiplier} style={[!nested && { color: colors.ink }, style, (!nested || explicit) && font]}>
      <InsideText.Provider value>{children}</InsideText.Provider>
    </RNText>
  )
}

export const TextInput = forwardRef<RNTextInput, TextInputProps>(function TextInput({ style, maxFontSizeMultiplier = MAX_TEXT_SCALE, ...rest }, ref) {
  return <RNTextInput ref={ref} {...rest} maxFontSizeMultiplier={maxFontSizeMultiplier} style={[style, fontOf(style).font]} />
})
