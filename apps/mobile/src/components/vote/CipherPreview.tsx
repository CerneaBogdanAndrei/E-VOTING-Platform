// „Ce primește serverul”: începutul criptotextelor reale ale buletinului (câte unul pe opțiune). Cât timp
// telefonul criptează, cifrele se amestecă; când buletinul e gata, se așază pe rând pe valorile adevărate.
// Așa se vede că din telefon nu pleacă numele ales, ci numere care par aleatoare.

import { useEffect, useState } from 'react'
import { View } from 'react-native'
import { Text } from '../ui/Text'
import type { Ballot } from '@evoting/crypto'
import { plural } from '../../lib/format'
import { makeStyles, mono } from '../../lib/theme'
import { useReducedMotion } from '../ui'

/** Câte rânduri se arată și câte cifre hex pe rând (încap pe lățimea unui telefon). */
const MAX_LINES = 4
const HEX_PER_PART = 12

const HEX = '0123456789abcdef'
const randomHex = (n: number) => Array.from({ length: n }, () => HEX[Math.floor(Math.random() * 16)]).join('')

const lineOf = (c: Ballot['ciphertexts'][number]) => `${c.a.slice(0, HEX_PER_PART)} ${c.b.slice(0, HEX_PER_PART)}`
const LINE_LENGTH = HEX_PER_PART * 2 + 1

/** Amestecă toate pozițiile de la `from` încolo (spațiul dintre cele două părți rămâne). */
const scramble = (real: string, from: number) =>
  real
    .split('')
    .map((ch, i) => (i < from || ch === ' ' ? ch : randomHex(1)))
    .join('')

export function CipherPreview({ ballot, options }: { ballot: Ballot | null; options: number }) {
  const styles = useStyles()
  const reduced = useReducedMotion()
  const count = Math.min(MAX_LINES, options)
  const real = ballot ? ballot.ciphertexts.slice(0, count).map(lineOf) : null
  const placeholder = Array.from({ length: count }, () => `${'·'.repeat(HEX_PER_PART)} ${'·'.repeat(HEX_PER_PART)}`)
  const [shown, setShown] = useState<string[]>(placeholder)
  const realKey = real?.join('|') ?? ''

  useEffect(() => {
    if (reduced) return
    const lines = realKey ? realKey.split('|') : null
    let settled = 0
    const timer = setInterval(() => {
      if (!lines) {
        // telefonul criptează: cifrele se schimbă continuu
        setShown(Array.from({ length: count }, () => `${randomHex(HEX_PER_PART)} ${randomHex(HEX_PER_PART)}`))
        return
      }
      // buletinul e gata: cifrele se așază de la stânga la dreapta, în ~0,7 s
      settled = Math.min(LINE_LENGTH, settled + 2)
      setShown(lines.map((l) => scramble(l, settled)))
      if (settled >= LINE_LENGTH) clearInterval(timer)
    }, 55)
    return () => clearInterval(timer)
  }, [realKey, count, reduced])

  const lines = reduced ? (real ?? placeholder) : shown
  const more = options - count
  return (
    <View style={styles.box} accessible accessibilityLabel="Votul criptat, așa cum îl primește serverul: numere care par aleatoare, fără numele ales">
      <Text style={styles.head}>Ce primește serverul</Text>
      {lines.map((l, i) => (
        <Text key={i} style={styles.line} numberOfLines={1}>
          <Text style={styles.index}>{i + 1} </Text>
          {l}…
        </Text>
      ))}
      {more > 0 && <Text style={styles.more}>și încă {plural(more, 'criptotext', 'criptotexte')}</Text>}
    </View>
  )
}

const useStyles = makeStyles((colors) => ({
  // noaptea, panoul rămâne mai închis decât foaia, cu o margine, ca să se vadă ca un ecran separat
  box: { backgroundColor: colors.code, borderRadius: 12, paddingVertical: 14, paddingHorizontal: 16, gap: 4, borderWidth: 1, borderColor: colors.codeLine },
  head: { fontSize: 14, fontWeight: '700', color: colors.codeMuted, marginBottom: 4 },
  line: { ...mono, fontSize: 14, lineHeight: 21, color: colors.codeInk },
  index: { color: colors.codeMuted },
  more: { fontSize: 13, color: colors.codeMuted, marginTop: 2 },
}))
