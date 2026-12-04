import type { ReactNode } from 'react'
import { Text } from './Text'
import { makeStyles } from '../../lib/theme'

// Scara tipografică: titlul mare (salutul, „Ai votat!”), titlul ecranului, titlul unei secțiuni, textul și
// textul discret. Titlurile sunt strânse și grele, textul e aerisit, ca să se citească ușor pe telefon.

export function Display({ children }: { children: ReactNode }) {
  const styles = useStyles()
  return (
    <Text style={styles.display} accessibilityRole="header">
      {children}
    </Text>
  )
}

export function H1({ children }: { children: ReactNode }) {
  const styles = useStyles()
  return (
    <Text style={styles.h1} accessibilityRole="header">
      {children}
    </Text>
  )
}

export function H2({ children }: { children: ReactNode }) {
  const styles = useStyles()
  return (
    <Text style={styles.h2} accessibilityRole="header">
      {children}
    </Text>
  )
}

export function P({ children, muted }: { children: ReactNode; muted?: boolean }) {
  const styles = useStyles()
  return <Text style={[styles.p, muted && styles.muted]}>{children}</Text>
}

const useStyles = makeStyles((colors) => ({
  display: { fontSize: 32, lineHeight: 37, fontWeight: '800', letterSpacing: -0.6, color: colors.ink },
  h1: { fontSize: 26, lineHeight: 31, fontWeight: '700', letterSpacing: -0.4, color: colors.ink },
  h2: { fontSize: 19, lineHeight: 24, fontWeight: '700', letterSpacing: -0.2, color: colors.ink },
  p: { fontSize: 16, lineHeight: 24, color: colors.ink2 },
  muted: { color: colors.muted, fontSize: 15, lineHeight: 22 },
}))
