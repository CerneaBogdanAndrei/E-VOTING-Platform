// „Șterge profilul”: tot ce a păstrat aplicația pe telefon, pentru toate serverele folosite vreodată, nu doar pentru
// cel curent: buletinul (cu CNP-ul, datele de pe cip și CAN-ul), cheile de vot, înregistrările și chitanțele fiecărui
// scrutin, blocarea, tema, serverul ales și registrul serverelor, datele serverului integrat și amintirile programate.
// Voturile deja trimise rămân în registrul public al fiecărui server (nu se pot șterge, și se numără).

import { currentServerKey } from '../api'
import { knownServers } from '../api/config'
import { APPEARANCE_KEY, LOCK_KEY, PROFILE_KEY, SERVER_CHOICE_KEY, SERVERS_KEY, sessionIndexKey, sessionKey } from './keys'
import { clearLocalServer } from './local-server'
import { cancelAllReminders } from './notifications'
import { secure } from './storage'
import { deleteVault } from './vault'

/** Scrutinele cu date păstrate pe un server (indexul sesiunilor). */
async function sessionIds(server: string): Promise<string[]> {
  try {
    const list: unknown = JSON.parse((await secure.get(sessionIndexKey(server))) ?? '[]')
    return Array.isArray(list) ? list.filter((id): id is string => typeof id === 'string') : []
  } catch {
    return []
  }
}

/** Șterge tot; aplicația trebuie apoi repornită (datele din memorie, inclusiv serverul integrat, pornesc de la zero). */
export async function wipeAllData(): Promise<{ servers: string[]; sessions: number }> {
  const servers = knownServers(currentServerKey)
  let sessions = 0
  for (const server of servers) {
    for (const id of await sessionIds(server)) {
      await secure.remove(sessionKey(server, id))
      sessions++
    }
    await secure.remove(sessionIndexKey(server))
  }
  for (const key of [PROFILE_KEY, LOCK_KEY, APPEARANCE_KEY, SERVER_CHOICE_KEY, SERVERS_KEY]) await secure.remove(key)
  clearLocalServer()
  deleteVault()
  await cancelAllReminders().catch(() => undefined)
  return { servers, sessions }
}
