// FLAG_SECURE pe ecranele sensibile (CNP-ul și profilul, votul, confirmarea și chitanța, CAN-ul): cât timp un astfel de
// ecran e în față, Android nu-l lasă în capturi de ecran, în înregistrări și nici în miniatura din lista aplicațiilor
// recente. Ecranele se pot suprapune (navigarea păstrează ecranul anterior în spate), deci se numără câte îl cer.
// Pe web și în teste modulul nativ lipsește, iar hook-ul nu face nimic.

import { useFocusEffect } from 'expo-router'
import { useCallback } from 'react'
import { securityModule } from './native'

let requests = 0

function apply() {
  try {
    securityModule?.setSecureScreen(requests > 0)
  } catch {
    // fără modulul nativ, nimic de făcut
  }
}

/** Pornește FLAG_SECURE cât timp ecranul e în față; îl oprește când utilizatorul pleacă de pe el. */
export function useSecureScreen() {
  useFocusEffect(
    useCallback(() => {
      requests++
      apply()
      return () => {
        requests = Math.max(0, requests - 1)
        apply()
      }
    }, []),
  )
}

/** Doar pentru teste: câte ecrane cer acum FLAG_SECURE. */
export const secureScreenRequests = () => requests
