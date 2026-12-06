import { useState } from 'react'
import { copyText } from '../../lib/clipboard'
import { shortHash } from '../../lib/format'
import { Fingerprint } from './Fingerprint'

/**
 * Hash afișat trunchiat; la click se copiază întreg. `linked`: face parte din perechea evidențiată a lanțului.
 * `fingerprint`: cu amprenta de culoare în față (codurile de urmărire și hash-urile anterioare din registru).
 */
export function Hash({ value, head, tail, linked, fingerprint }: { value: string; head?: number; tail?: number; linked?: boolean; fingerprint?: boolean }) {
  const [copied, setCopied] = useState(false)
  const copy = async () => {
    if (await copyText(value)) {
      setCopied(true)
      setTimeout(() => setCopied(false), 1200)
    }
  }
  return (
    <button
      type="button"
      className={`hash${copied ? ' hash-copied' : linked ? ' hash-linked' : ''}`}
      title={`${value} (click: copiază)`}
      aria-label={`${shortHash(value, head, tail)}, copiază valoarea întreagă`}
      onClick={copy}
    >
      {fingerprint && <Fingerprint hash={value} />}
      {copied ? 'copiat' : shortHash(value, head, tail)}
    </button>
  )
}
