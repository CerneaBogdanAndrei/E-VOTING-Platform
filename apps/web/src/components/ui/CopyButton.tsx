import { useState } from 'react'
import { copyText } from '../../lib/clipboard'
import { Icon } from './Icon'

/**
 * „Copiază” lângă un text afișat o singură dată (token-ul unui membru, comenzile trustees, hash-ul board-ului).
 * După copiere, butonul arată „Copiat” cu o bifă, iar cititorul de ecran anunță același lucru.
 */
export function CopyButton({ text, label = 'Copiază' }: { text: string; label?: string }) {
  const [copied, setCopied] = useState(false)
  const copy = async () => {
    if (await copyText(text)) {
      setCopied(true)
      setTimeout(() => setCopied(false), 1600)
    }
  }
  return (
    <>
      <button type="button" className={`btn btn-small copy-btn${copied ? ' copy-done' : ''}`} onClick={copy}>
        <Icon name={copied ? 'check' : 'copy'} size={16} />
        {/* ambele texte stau unul peste altul, ca butonul să aibă lățimea celui mai lung și să nu se miște la „Copiat” */}
        <span className="copy-label">
          <span aria-hidden={copied}>{label}</span>
          <span aria-hidden={!copied}>Copiat</span>
        </span>
      </button>
      <span className="sr-only" role="status">
        {copied ? 'Copiat în clipboard' : ''}
      </span>
    </>
  )
}
