import { useState, type ReactNode } from 'react'
import { Pressable, StyleSheet, Switch, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { colors, radius } from '../../lib/theme'

/** Un grup de rânduri, ca în setările telefonului, cu titlu deasupra. */
export function Section({ title, children, footer }: { title?: string; children: ReactNode; footer?: string }) {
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
  const content = (
    <>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={[styles.rowTitle, tone === 'bad' && { color: colors.bad }, tone === 'accent' && { color: colors.accent2 }]}>{title}</Text>
        {subtitle && <Text style={styles.rowSubtitle}>{subtitle}</Text>}
      </View>
      {value && <Text style={styles.rowValue}>{value}</Text>}
      {onPress && <Text style={styles.chevron}>›</Text>}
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
        trackColor={{ true: colors.accent, false: colors.line2 }}
        thumbColor="#fff"
      />
    </View>
  )
}

/** „Detalii tehnice”: explicațiile pentru cine vrea să știe cum funcționează, ascunse implicit. */
export function Details({ title = 'Detalii tehnice', children }: { title?: string; children: ReactNode }) {
  const [open, setOpen] = useState(false)
  return (
    <View style={styles.details}>
      <Pressable onPress={() => setOpen(!open)} accessibilityRole="button" accessibilityState={{ expanded: open }} style={styles.detailsHead} hitSlop={6}>
        <Text style={styles.detailsTitle}>{title}</Text>
        <Text style={styles.detailsArrow}>{open ? '▴' : '▾'}</Text>
      </Pressable>
      {open && <View style={{ gap: 8, paddingTop: 4 }}>{children}</View>}
    </View>
  )
}

/** Butoanele de jos ale unui ecran, mereu vizibile (deasupra barei de navigare a telefonului). */
export function Footer({ children }: { children: ReactNode }) {
  const insets = useSafeAreaInsets()
  return <View style={[styles.footer, { paddingBottom: 12 + insets.bottom }]}>{children}</View>
}

/** Un pas numerotat dintr-o listă de explicații. */
export function Step({ n, title, text }: { n: number | string; title: string; text?: string }) {
  return (
    <View style={styles.step}>
      <View style={styles.stepDot}>
        <Text style={styles.stepNum}>{n}</Text>
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={styles.stepTitle}>{title}</Text>
        {text && <Text style={styles.stepText}>{text}</Text>}
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  sectionTitle: { fontSize: 13, fontWeight: '700', color: colors.muted, textTransform: 'uppercase', letterSpacing: 0.6, paddingHorizontal: 4 },
  sectionFooter: { fontSize: 13, color: colors.muted, lineHeight: 18, paddingHorizontal: 4 },
  group: { backgroundColor: colors.surface, borderRadius: radius, borderWidth: 1, borderColor: colors.line, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 14, minHeight: 56 },
  rowBorder: { borderBottomWidth: 1, borderBottomColor: colors.line },
  rowTitle: { fontSize: 16, fontWeight: '600', color: colors.ink },
  rowSubtitle: { fontSize: 13, color: colors.muted, lineHeight: 18 },
  rowValue: { fontSize: 14, color: colors.ink2, maxWidth: '45%', textAlign: 'right' },
  chevron: { fontSize: 24, color: colors.line2, marginTop: -2 },
  details: { borderTopWidth: 1, borderTopColor: colors.line, paddingTop: 10 },
  detailsHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  detailsTitle: { fontSize: 14, fontWeight: '600', color: colors.accent2 },
  detailsArrow: { fontSize: 14, color: colors.accent2 },
  footer: { paddingHorizontal: 16, paddingTop: 12, gap: 10, backgroundColor: colors.surface, borderTopWidth: 1, borderTopColor: colors.line },
  step: { flexDirection: 'row', gap: 12, alignItems: 'flex-start', paddingVertical: 4 },
  stepDot: { width: 26, height: 26, borderRadius: 13, backgroundColor: colors.accentSoft, alignItems: 'center', justifyContent: 'center' },
  stepNum: { fontSize: 13, fontWeight: '700', color: colors.accent2 },
  stepTitle: { fontSize: 15, fontWeight: '600', color: colors.ink },
  stepText: { fontSize: 14, color: colors.ink2, lineHeight: 20 },
})
