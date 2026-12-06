import type { CSSProperties } from 'react'
import { hashColors } from '../../api'

/**
 * Amprenta de culoare a unui hash (aceeași ca în aplicația de telefon): patru dungi colorate, calculate din cod.
 * Codul din chitanță și intrarea din registru se recunosc dintr-o privire, iar o intrare și „hash-ul anterior” al
 * celei de după au aceleași culori. Culorile pentru ambele teme stau în variabile CSS; tema le alege, fără re-randare.
 * E decorativă (aria-hidden): dovada rămâne codul scris.
 */
export function Fingerprint({ hash }: { hash: string }) {
  const light = hashColors(hash, 'light')
  const dark = hashColors(hash, 'dark')
  return (
    <span className="fp" aria-hidden="true">
      {light.map((c, i) => (
        <i key={i} style={{ '--fp-l': c, '--fp-d': dark[i] } as CSSProperties} />
      ))}
    </span>
  )
}
