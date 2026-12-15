// Protecția împotriva cipurilor copiate, pe înțeles: ce a aflat telefonul la citire (Chip Authentication,
// Active Authentication) și cum a confirmat serverul. Folosit de aplicație (ecranul de confirmare, profilul).

import type { ChipCheck, ChipEvidence } from '../contract/voter.js'

export interface ChipSummary {
  tone: 'ok' | 'warn' | 'neutral'
  title: string
  text: string
  /** Rânduri pentru „Detalii tehnice”: ce grupuri de date are cipul, ce protocoale au mers. */
  details: string[]
}

const STATUS: Record<string, string> = {
  ok: 'reușită',
  done: 'cipul a semnat provocarea',
  failed: 'nu a reușit',
  unsupported: 'cipul nu o oferă',
}

/** Rezumatul verificării anti-copiere de la citirea cipului. */
export function chipSummary(evidence: ChipEvidence | undefined): ChipSummary {
  if (!evidence) {
    return {
      tone: 'neutral',
      title: 'Cipul nu a fost verificat împotriva copierii',
      text: 'Profilul a fost citit cu o versiune mai veche a aplicației. Citește din nou cipul ca să afli dacă buletinul tău își poate dovedi originalitatea.',
      details: [],
    }
  }
  const details: string[] = []
  if (evidence.dataGroups?.length) details.push(`Grupuri de date pe cip: ${evidence.dataGroups.join(', ')}`)
  if (evidence.pace) details.push(`Canal securizat: ${evidence.pace}`)
  const ca = evidence.chipAuthentication
  const aa = evidence.activeAuthentication
  if (ca) details.push(`Chip Authentication: ${STATUS[ca] ?? ca}${evidence.caError ? ` (${evidence.caError})` : ''}`)
  if (aa) details.push(`Active Authentication: ${STATUS[aa] ?? aa}${evidence.aaError ? ` (${evidence.aaError})` : ''}`)

  const proven = ca === 'ok' ? 'Chip Authentication' : aa === 'done' ? 'Active Authentication' : null
  if (proven) {
    return {
      tone: 'ok',
      title: 'Cip original',
      text: `Cipul a dovedit că are cheia secretă pusă de stat (${proven}), deci datele nu sunt copiate pe alt cip.`,
      details,
    }
  }
  if (ca === 'failed' || aa === 'failed') {
    return {
      tone: 'warn',
      title: 'Originalitatea cipului nu s-a putut verifica',
      text: 'Datele sunt semnate de stat, dar cipul nu a răspuns la verificarea anti-copiere. Încearcă din nou citirea, ținând telefonul nemișcat.',
      details,
    }
  }
  return {
    tone: 'neutral',
    title: 'Cipul nu oferă verificarea anti-copiere',
    text: 'Datele rămân verificate prin semnătura statului (Passive Authentication).',
    details,
  }
}

/** Cum a confirmat serverul, la înregistrare, că datele vin de pe cipul original. */
export function chipCheckLabel(check: ChipCheck | undefined): string {
  if (check === 'active-authentication') return 'Cip original, confirmat de server (semnătura cipului)'
  if (check === 'chip-authentication') return 'Cip original, verificat de telefon (Chip Authentication)'
  return 'Originalitatea cipului nu a fost dovedită'
}
