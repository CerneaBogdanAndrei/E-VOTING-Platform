import { Pressable, View } from 'react-native'
import { Text } from './Text'
import { makeStyles } from '../../lib/theme'

/** Alegerea uneia din câteva variante, pe un rând (de exemplu aspectul: automat, luminos, întunecat). */
export function Segmented<T extends string>({
  value,
  options,
  onChange,
  label,
}: {
  value: T
  options: { value: T; label: string }[]
  onChange: (v: T) => void
  label: string
}) {
  const styles = useStyles()
  return (
    <View style={styles.track} accessibilityRole="radiogroup" accessibilityLabel={label}>
      {options.map((o) => {
        const on = o.value === value
        return (
          <Pressable
            key={o.value}
            onPress={() => onChange(o.value)}
            accessibilityRole="radio"
            accessibilityState={{ checked: on }}
            style={[styles.option, on && styles.optionOn]}
          >
            <Text style={[styles.text, on && styles.textOn]}>{o.label}</Text>
          </Pressable>
        )
      })}
    </View>
  )
}

const useStyles = makeStyles((colors) => ({
  track: { flexDirection: 'row', backgroundColor: colors.surface2, borderRadius: 12, padding: 4, borderWidth: 1, borderColor: colors.line },
  option: { flex: 1, minHeight: 42, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  optionOn: {
    backgroundColor: colors.surface,
    shadowColor: colors.shadow,
    shadowOpacity: 0.12,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 1 },
    elevation: 2,
  },
  text: { fontSize: 15, fontWeight: '600', color: colors.muted },
  textOn: { color: colors.ink, fontWeight: '700' },
}))
