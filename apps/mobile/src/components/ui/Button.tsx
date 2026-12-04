import { ActivityIndicator, Animated, Pressable } from 'react-native'
import { Text } from './Text'
import { makeStyles, useTheme } from '../../lib/theme'
import { usePressScale } from './Motion'

type Variant = 'primary' | 'secondary' | 'danger'

export function Button({
  title,
  onPress,
  variant = 'primary',
  disabled,
  loading,
}: {
  title: string
  onPress: () => void
  variant?: Variant
  disabled?: boolean
  loading?: boolean
}) {
  const styles = useStyles()
  const { colors } = useTheme()
  const inactive = disabled || loading
  const press = usePressScale()
  return (
    <Animated.View style={press.style}>
      <Pressable
        onPress={onPress}
        onPressIn={press.onPressIn}
        onPressOut={press.onPressOut}
        disabled={inactive}
        accessibilityRole="button"
        accessibilityState={{ disabled: inactive, busy: loading }}
        style={({ pressed }) => [styles.button, styles[variant], inactive && styles.disabled, pressed && styles.pressed]}
      >
        {loading ? (
          <ActivityIndicator color={variant === 'secondary' ? colors.accent2 : colors.onAccent} />
        ) : (
          <Text style={[styles.text, variant === 'secondary' && styles.secondaryText]}>{title}</Text>
        )}
      </Pressable>
    </Animated.View>
  )
}

/** Acțiune secundară, ca un link. */
export function LinkButton({ title, onPress }: { title: string; onPress: () => void }) {
  const styles = useStyles()
  return (
    <Pressable onPress={onPress} accessibilityRole="button" hitSlop={8}>
      {({ pressed }) => <Text style={[styles.link, pressed && { opacity: 0.6 }]}>{title}</Text>}
    </Pressable>
  )
}

const useStyles = makeStyles((colors) => ({
  button: {
    minHeight: 54,
    borderRadius: 14,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
  },
  primary: { backgroundColor: colors.accent, borderColor: colors.accent },
  secondary: { backgroundColor: 'transparent', borderColor: colors.line2 },
  danger: { backgroundColor: colors.bad, borderColor: colors.bad },
  text: { color: colors.onAccent, fontSize: 17, fontWeight: '700' },
  secondaryText: { color: colors.accent2 },
  disabled: { opacity: 0.4 },
  pressed: { opacity: 0.88 },
  link: { color: colors.accent2, fontSize: 16, fontWeight: '600', paddingVertical: 4 },
}))
