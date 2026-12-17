// „Șterge profilul”: datele tuturor serverelor folosite vreodată (nu doar ale celui curent), profilul, preferințele,
// datele serverului integrat și amintirile dispar. SecureStore e simulat în memorie, ca să se vadă ce rămâne.

import { beforeEach, describe, expect, it, jest } from '@jest/globals'
import { currentServerKey } from '../src/api'
import { rememberServer, serverKey, usedServers } from '../src/api/config'
import { APPEARANCE_KEY, LOCK_KEY, PROFILE_KEY, SERVER_CHOICE_KEY, SERVERS_KEY, sessionIndexKey, sessionKey } from '../src/lib/keys'
import { localServerStorage } from '../src/lib/local-server'
import { wipeAllData } from '../src/lib/wipe'

const mockStore = new Map<string, string>()
jest.mock('expo-secure-store', () => ({
  getItem: (k: string) => mockStore.get(k) ?? null,
  getItemAsync: async (k: string) => mockStore.get(k) ?? null,
  setItem: (k: string, v: string) => void mockStore.set(k, v),
  setItemAsync: async (k: string, v: string) => void mockStore.set(k, v),
  deleteItemAsync: async (k: string) => void mockStore.delete(k),
}))
const mockCancelled: string[] = []
jest.mock('../src/lib/notifications', () => ({
  cancelAllReminders: async () => void mockCancelled.push('toate'),
}))

describe('ștergerea profilului', () => {
  beforeEach(() => {
    mockStore.clear()
    mockCancelled.length = 0
  })

  it('datele unui server folosit anterior (și ale celui integrat) nu mai există după ștergere', async () => {
    // un server folosit înainte (alt adresă decât cea de acum), notat în registru, cu un vot și chitanța lui
    const old = serverKey({ kind: 'remote', url: 'https://vot.universitate.ro' })
    rememberServer(old)
    mockStore.set(sessionIndexKey(old), JSON.stringify(['consiliu-2026', 'senat/2026']))
    mockStore.set(sessionKey(old, 'consiliu-2026'), JSON.stringify({ credential: { secretKey: 'secret' }, receipt: { trackingCode: 'abc' } }))
    mockStore.set(sessionKey(old, 'senat/2026'), JSON.stringify({ credential: { secretKey: 'alt secret' } }))
    // serverul integrat, cel de acum (aplicația pornește pe el în teste)
    expect(currentServerKey).toBe('local')
    mockStore.set(sessionIndexKey('local'), JSON.stringify(['demo']))
    mockStore.set(sessionKey('local', 'demo'), JSON.stringify({ credential: { secretKey: 'demo' } }))
    mockStore.set(PROFILE_KEY, JSON.stringify({ cnp: '5040312170018', chip: { can: '123456' } }))
    mockStore.set(LOCK_KEY, 'on')
    mockStore.set(APPEARANCE_KEY, 'dark')
    mockStore.set(SERVER_CHOICE_KEY, 'https://vot.universitate.ro')
    expect(usedServers()).toContain(old)
    localServerStorage.save('{"elections":[]}')
    expect(await localServerStorage.load()).not.toBeNull()

    const result = await wipeAllData()
    expect(result.servers).toEqual(expect.arrayContaining(['local', old]))
    expect(result.sessions).toBe(3)
    // nimic din SecureStore nu mai rămâne: nici sesiunile serverului vechi, nici profilul (CNP-ul, CAN-ul), nici setările
    expect([...mockStore.keys()]).toEqual([])
    expect(mockStore.has(SERVERS_KEY)).toBe(false)
    expect(await localServerStorage.load()).toBeNull()
    expect(mockCancelled).toEqual(['toate'])
  })
})
