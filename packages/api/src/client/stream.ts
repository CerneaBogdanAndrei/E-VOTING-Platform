// Pachetul de audit descărcat în flux (NDJSON, GET /elections/:id/audit-bundle/stream): serverul trimite
// board-ul bucată cu bucată, fără să-l construiască întreg în memorie, iar clientul îl primește linie cu
// linie. Pentru board-uri de zeci de mii de buletine; rezultatul e același obiect ca getAuditBundle.

import type { BoardEntry } from '@evoting/crypto'
import { ApiError, type AuditBundleResponse } from '../contract/index.js'

type Header = Omit<AuditBundleResponse, 'board'>

/**
 * Descarcă pachetul în flux. `onProgress` primește câte buletine au sosit până acum. Un flux întrerupt
 * (mai puține intrări decât spune antetul) e o eroare, nu un pachet mai scurt.
 */
export async function fetchAuditBundleStream(baseUrl: string, id: string, onProgress?: (entries: number) => void): Promise<AuditBundleResponse> {
  const res = await fetch(`${baseUrl.replace(/\/$/, '')}/elections/${encodeURIComponent(id)}/audit-bundle/stream`)
  if (!res.ok || !res.body) {
    const text = await res.text().catch(() => '')
    let message = text || res.statusText
    try {
      message = (JSON.parse(text) as { message?: string }).message ?? message
    } catch {
      // răspunsul nu e JSON: rămâne textul
    }
    throw new ApiError(res.status, message)
  }
  let header: Header | null = null
  const board: BoardEntry[] = []
  const take = (line: string) => {
    if (!line.trim()) return
    const item = JSON.parse(line) as { header?: Header; entry?: BoardEntry }
    if (item.header) header = item.header
    else if (item.entry) {
      board.push(item.entry)
      onProgress?.(board.length)
    }
  }
  const decoder = new TextDecoder()
  const reader = res.body.getReader()
  let rest = ''
  for (;;) {
    const { value, done } = await reader.read()
    if (done) break
    rest += decoder.decode(value, { stream: true })
    const lines = rest.split('\n')
    rest = lines.pop() ?? ''
    lines.forEach(take)
  }
  take(rest + decoder.decode())
  const h = header as Header | null
  if (!h) throw new Error('Pachetul de audit în flux nu are antet')
  if (board.length !== h.head.seq) throw new Error(`Pachetul de audit s-a întrerupt: ${board.length} din ${h.head.seq} buletine`)
  return { ...h, board }
}
