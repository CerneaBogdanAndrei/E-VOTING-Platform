// Stocarea criptată a aplicației: pe telefon SecureStore (cheie din Android Keystore), pe web (doar pentru
// demonstrații) localStorage. Toate funcțiile înghit erorile: fără stocare, aplicația merge doar în memorie.

import { Platform } from 'react-native'
import * as SecureStore from 'expo-secure-store'

const web = Platform.OS === 'web'

/** Doar textele sunt valori valide (în teste, modulul nativ simulat poate întoarce altceva). */
const text = (v: unknown): string | null => (typeof v === 'string' ? v : null)

export const secure = {
  /** Citire sincronă: pentru setările de care depinde pornirea (serverul ales). */
  getSync(key: string): string | null {
    try {
      if (web) return text(globalThis.localStorage?.getItem(key))
      return text(SecureStore.getItem(key))
    } catch {
      return null
    }
  },
  async get(key: string): Promise<string | null> {
    try {
      if (web) return text(globalThis.localStorage?.getItem(key))
      return text(await SecureStore.getItemAsync(key))
    } catch {
      return null
    }
  },
  async set(key: string, value: string): Promise<void> {
    try {
      if (web) globalThis.localStorage?.setItem(key, value)
      else await SecureStore.setItemAsync(key, value)
    } catch {
      // fără stocare persistentă, valoarea rămâne doar în memorie
    }
  },
  setSync(key: string, value: string) {
    try {
      if (web) globalThis.localStorage?.setItem(key, value)
      else SecureStore.setItem(key, value)
    } catch {
      // idem
    }
  },
  async remove(key: string): Promise<void> {
    try {
      if (web) globalThis.localStorage?.removeItem(key)
      else await SecureStore.deleteItemAsync(key)
    } catch {
      // nimic de șters
    }
  },
}

/** Cheile din SecureStore acceptă doar litere, cifre, „.”, „-” și „_”. */
export const safeKey = (s: string) => s.replace(/[^A-Za-z0-9._-]/g, '_').slice(0, 80)
