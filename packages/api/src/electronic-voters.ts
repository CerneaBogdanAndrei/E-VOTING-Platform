// Votul electronic e un canal în plus pe lângă votul la secție. Ca nimeni să nu voteze de două ori, comisia
// află, după închiderea votului electronic, cine l-a folosit deja și îl taie de pe lista de la secție.
// Regula de mai jos e aceeași pe serverul real și pe cel integrat.

import type { ElectionStatus } from './contract/index.js'

/**
 * De ce nu se poate cere încă lista celor care au votat electronic, sau null dacă se poate. Doar după închidere:
 * în timpul votului, lista ar arăta cine a votat deja, deci cineva ar putea urmări sau presa alegătorii.
 */
export function electronicVotersRefusal(status: ElectionStatus): string | null {
  if (status === 'closed' || status === 'tallied') return null
  if (status === 'cancelled') return 'Votul electronic a fost anulat: niciun vot electronic nu contează, deci toți alegătorii votează la secție'
  return 'Lista celor care au votat electronic se poate cere doar după închiderea votului electronic'
}
