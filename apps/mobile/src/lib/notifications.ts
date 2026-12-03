// Amintirile locale ale unui scrutin: la deschiderea votului și cu o oră înainte de închidere.
// Se programează pe telefon (expo-notifications), fără server și fără niciun cont de notificări push:
// nimeni nu află că alegătorul a cerut o amintire. După vot, amintirile scrutinului se anulează.

import * as Notifications from 'expo-notifications'
import { Platform } from 'react-native'
import type { Election } from '../api'

const CHANNEL = 'scrutine'
const HOUR = 3600_000

/** Pe web nu există notificări programate; acolo butonul nu apare. */
export const remindersSupported = Platform.OS !== 'web'

if (remindersSupported) {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }),
  })
}

/** Momentele amintirilor care mai sunt în viitor: deschiderea și o oră înainte de închidere. */
export function reminderTimes(e: Pick<Election, 'title' | 'opensAt' | 'closesAt' | 'status'>, now = Date.now()) {
  const out: { at: Date; title: string; body: string }[] = []
  const opens = Date.parse(e.opensAt)
  const closes = Date.parse(e.closesAt)
  if (e.status === 'draft' && opens > now + 60_000) out.push({ at: new Date(opens), title: 'Votul s-a deschis', body: e.title })
  if ((e.status === 'draft' || e.status === 'open') && closes - HOUR > now + 60_000) {
    out.push({ at: new Date(closes - HOUR), title: 'Mai e o oră până la închiderea votului', body: e.title })
  }
  return out
}

async function scheduledFor(electionId: string) {
  const all = await Notifications.getAllScheduledNotificationsAsync()
  return all.filter((n) => (n.content.data as { electionId?: string } | null)?.electionId === electionId)
}

export async function hasReminders(electionId: string): Promise<boolean> {
  if (!remindersSupported) return false
  return (await scheduledFor(electionId)).length > 0
}

export async function cancelReminders(electionId: string): Promise<void> {
  if (!remindersSupported) return
  for (const n of await scheduledFor(electionId)) await Notifications.cancelScheduledNotificationAsync(n.identifier)
}

/** Programează amintirile; întoarce câte au fost programate (0 dacă permisiunea e refuzată sau nu mai e nimic în viitor). */
export async function scheduleReminders(e: Election): Promise<number> {
  if (!remindersSupported) return 0
  let permission = await Notifications.getPermissionsAsync()
  if (!permission.granted && permission.canAskAgain) permission = await Notifications.requestPermissionsAsync()
  if (!permission.granted) throw new Error('Notificările sunt oprite pentru aplicație; pornește-le din setările telefonului.')
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync(CHANNEL, { name: 'Scrutine', importance: Notifications.AndroidImportance.DEFAULT })
  }
  await cancelReminders(e.id)
  const times = reminderTimes(e)
  for (const r of times) {
    await Notifications.scheduleNotificationAsync({
      content: { title: r.title, body: r.body, data: { electionId: e.id } },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: r.at, channelId: CHANNEL },
    })
  }
  return times.length
}

/** La atingerea unei amintiri, aplicația deschide scrutinul ei. */
export function onReminderOpened(open: (electionId: string) => void): () => void {
  if (!remindersSupported) return () => undefined
  const sub = Notifications.addNotificationResponseReceivedListener((response) => {
    const id = (response.notification.request.content.data as { electionId?: string } | null)?.electionId
    if (id) open(id)
  })
  return () => sub.remove()
}

/** Toate amintirile (la ștergerea profilului sau a datelor). */
export async function cancelAllReminders(): Promise<void> {
  if (!remindersSupported) return
  await Notifications.cancelAllScheduledNotificationsAsync()
}
