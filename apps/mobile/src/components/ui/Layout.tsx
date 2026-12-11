import { useState, type ReactNode } from 'react'
import { Pressable, Switch, View } from 'react-native'
import { SMALL_TEXT_SCALE, Text } from './Text'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { makeStyles, radius, useTheme } from '../../lib/theme'

/** Un grup de rânduri, ca în setările telefonului, cu titlu deasupra. */
export function Section({ title, children, footer }: { title?: string; children: ReactNode; footer?: string }) {
  const styles = useStyles()
  return (
    <View style={{ gap: 6 }}>
      {title && <Text style={styles.sectionTitle}>{title}</Text>}
      <View style={styles.group}>{children}</View>
      {footer && <Text style={styles.sectionFooter}>{footer}</Text>}
    </View>
  )
}

/** Un rând dintr-o secțiune: titlu, explicație, valoare sau săgeată spre alt ecran. */
export function Row({
  title,
  subtitle,
  value,
  onPress,
  tone,
  last,
}: {
  title: string
  subtitle?: string
  value?: string
  onPress?: () => void
  tone?: 'bad' | 'accent'
  last?: boolean
}) {
  const styles = useStyles()
  const { colors } = useTheme()
  const content = (
    <>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={[styles.rowTitle, tone === 'bad' && { color: colors.bad }, tone === 'accent' && { color: colors.accent2 }]}>{title}</Text>
        {subtitle && <Text style={styles.rowSubtitle}>{subtitle}</Text>}
      </View>
      {value && <Text style={styles.rowValue}>{value}</Text>}
      {onPress && <Chevron direction="right" color={colors.line2} />}
    </>
  )
  if (!onPress) return <View style={[styles.row, !last && styles.rowBorder]}>{content}</View>
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => [styles.row, !last && styles.rowBorder, pressed && { backgroundColor: colors.surface2 }]}
    >
      {content}
    </Pressable>
  )
}

/** Rând cu comutator (pornit / oprit). */
export function SwitchRow({
  title,
  subtitle,
  value,
  onChange,
  disabled,
  last,
}: {
  title: string
  subtitle?: string
  value: boolean
  onChange: (v: boolean) => void
  disabled?: boolean
  last?: boolean
}) {
  const styles = useStyles()
  const { colors } = useTheme()
  return (
    <View style={[styles.row, !last && styles.rowBorder]}>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={styles.rowTitle}>{title}</Text>
        {subtitle && <Text style={styles.rowSubtitle}>{subtitle}</Text>}
      </View>
      <Switch
        value={value}
        onValueChange={onChange}
        disabled={disabled}
        accessibilityLabel={title}
        accessibilityHint={subtitle}
        trackColor={{ true: colors.accent, false: colors.line2 }}
        thumbColor="#fff"
      />
    </View>
  )
}

/** „Detalii tehnice”: explicațiile pentru cine vrea să știe cum funcționează, ascunse implicit. */
export function Details({ title = 'Detalii tehnice', children }: { title?: string; children: ReactNode }) {
  const styles = useStyles()
  const { colors } = useTheme()
  const [open, setOpen] = useState(false)
  return (
    <View style={styles.details}>
      <Pressable onPress={() => setOpen(!open)} accessibilityRole="button" accessibilityState={{ expanded: open }} style={styles.detailsHead} hitSlop={6}>
        <Text style={styles.detailsTitle}>{title}</Text>
        <Chevron direction={open ? 'up' : 'down'} color={colors.accent2} />
      </Pressable>
      {open && <View style={{ gap: 8, paddingTop: 4 }}>{children}</View>}
    </View>
  )
}

/** Butoanele de jos ale unui ecran, mereu vizibile (deasupra barei de navigare a telefonului). */
export function Footer({ children }: { children: ReactNode }) {
  const styles = useStyles()
  const insets = useSafeAreaInsets()
  return <View style={[styles.footer, { paddingBottom: 12 + insets.bottom }]}>{children}</View>
}

/** Un pas numerotat dintr-o listă de explicații. */
export function Step({ n, title, text }: { n: number | string; title: string; text?: string }) {
  const styles = useStyles()
  return (
    <View style={styles.step} accessible accessibilityLabel={[`Pasul ${n}: ${title}`, text].filter(Boolean).join('. ')}>
      <View style={styles.stepDot}>
        <Text style={styles.stepNum} maxFontSizeMultiplier={SMALL_TEXT_SCALE}>
          {n}
        </Text>
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={styles.stepTitle}>{title}</Text>
        {text && <Text style={styles.stepText}>{text}</Text>}
      </View>
    </View>
  )
}

/** Săgeata unui rând sau a unei secțiuni care se deschide, desenată din două linii. */
export function Chevron({ direction, color, size = 8 }: { direction: 'right' | 'down' | 'up'; color: string; size?: number }) {
  const rotate = { right: '-45deg', down: '45deg', up: '-135deg' }[direction]
  return (
    <View style={{ width: size * 1.6, height: size * 1.6, alignItems: 'center', justifyContent: 'center' }}>
      <View style={{ width: size, height: size, borderRightWidth: 2, borderBottomWidth: 2, borderColor: color, transform: [{ rotate }] }} />
    </View>
  )
}

const useStyles = makeStyles((colors) => ({
  sectionTitle: { fontSize: 16, fontWeight: '700', color: colors.ink, paddingHorizontal: 2 },
  sectionFooter: { fontSize: 14, color: colors.muted, lineHeight: 20, paddingHorizontal: 2 },
  group: { backgroundColor: colors.surface, borderRadius: radius, borderWidth: 1, borderColor: colors.line, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 15, minHeight: 58 },
  rowBorder: { borderBottomWidth: 1, borderBottomColor: colors.line },
  rowTitle: { fontSize: 17, fontWeight: '600', color: colors.ink },
  rowSubtitle: { fontSize: 14, color: colors.muted, lineHeight: 20 },
  rowValue: { fontSize: 15, color: colors.ink2, maxWidth: '45%', textAlign: 'right' },
  details: { borderTopWidth: 1, borderTopColor: colors.line, paddingTop: 10 },
  detailsHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  detailsTitle: { fontSize: 15, fontWeight: '600', color: colors.accent2 },
  footer: { paddingHorizontal: 20, paddingTop: 12, gap: 10, backgroundColor: colors.surface, borderTopWidth: 1, borderTopColor: colors.line },
  step: { flexDirection: 'row', gap: 12, alignItems: 'flex-start', paddingVertical: 4 },
  stepDot: { width: 26, height: 26, borderRadius: 13, backgroundColor: colors.accentSoft, alignItems: 'center', justifyContent: 'center' },
  stepNum: { fontSize: 13, fontWeight: '700', color: colors.accent2 },
  stepTitle: { fontSize: 16, fontWeight: '700', color: colors.ink },
  stepText: { fontSize: 15, color: colors.ink2, lineHeight: 22 },
}))
