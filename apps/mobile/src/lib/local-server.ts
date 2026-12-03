// Unde își păstrează serverul integrat datele: un fișier JSON în folderul privat al aplicației
// (Android îl șterge doar la dezinstalare sau la „Șterge datele”). Pe web, localStorage; în teste, memoria.

import { Platform } from 'react-native'
import type { MockStorage } from '@evoting/api'

const FILE_NAME = 'server-integrat.json'
const WEB_KEY = 'evoting.server-integrat'

let memory: string | null = null
/** După ștergere, nimic nu se mai scrie până la repornirea aplicației (o salvare întârziată ar readuce datele). */
let cleared = false

function nativeFile() {
  // importul se face aici, ca testele (Jest) și web-ul să nu încarce modulul nativ
  const { File, Paths } = require('expo-file-system') as typeof import('expo-file-system')
  return new File(Paths.document, FILE_NAME)
}

export const localServerStorage: MockStorage = {
  async load() {
    try {
      if (process.env.NODE_ENV === 'test') return memory
      if (Platform.OS === 'web') return globalThis.localStorage?.getItem(WEB_KEY) ?? null
      const file = nativeFile()
      return file.exists ? await file.text() : null
    } catch {
      return null
    }
  },
  save(json) {
    if (cleared) return
    if (process.env.NODE_ENV === 'test') {
      memory = json
      return
    }
    if (Platform.OS === 'web') {
      globalThis.localStorage?.setItem(WEB_KEY, json)
      return
    }
    const file = nativeFile()
    if (!file.exists) file.create()
    file.write(json)
  },
}

/** Șterge datele serverului integrat; la repornire, scrutinele de demonstrație se generează din nou. */
export function clearLocalServer() {
  cleared = true
  memory = null
  try {
    if (Platform.OS === 'web') globalThis.localStorage?.removeItem(WEB_KEY)
    else if (process.env.NODE_ENV !== 'test') {
      const file = nativeFile()
      if (file.exists) file.delete()
    }
  } catch {
    // nimic de șters
  }
}
