import { View, type TextInputProps } from 'react-native'
import { Text, TextInput } from './Text'
import { makeStyles, useTheme } from '../../lib/theme'

/** Câmp de text cu etichetă și, dedesubt, o explicație sau o eroare. */
export function Field({ label, hint, error, ...input }: TextInputProps & { label: string; hint?: string; error?: string }) {
  const styles = useStyles()
  const { colors } = useTheme()
  return (
    <View style={{ gap: 6 }}>
      {/* cititorul de ecran (TalkBack) anunță eticheta odată cu câmpul, nu separat */}
      <Text style={styles.label} importantForAccessibility="no" accessibilityElementsHidden>
        {label}
      </Text>
      <TextInput
        placeholderTextColor={colors.muted}
        accessibilityLabel={label}
        accessibilityHint={error ?? hint}
        {...input}
        style={[styles.input, error ? { borderColor: colors.bad } : null, input.style]}
      />
      {error ? (
        <Text style={styles.fieldError} accessibilityRole="alert" accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : hint ? (
        <Text style={styles.hint}>{hint}</Text>
      ) : null}
    </View>
  )
}

const useStyles = makeStyles((colors) => ({
  label: { fontSize: 15, fontWeight: '600', color: colors.ink },
  input: {
    minHeight: 54,
    borderColor: colors.line2,
    borderRadius: 12,
    borderWidth: 1.5,
    paddingHorizontal: 14,
    fontSize: 18,
    color: colors.ink,
    backgroundColor: colors.surface,
  },
  hint: { fontSize: 14, lineHeight: 20, color: colors.muted },
  fieldError: { fontSize: 14, lineHeight: 20, color: colors.bad },
}))
