import { useEffect, useState } from 'react'
import type { Election } from '../../api'
import { errorMessage, formatDateTime } from '../../lib/format'
import { cancelReminders, hasReminders, reminderTimes, remindersSupported, scheduleReminders } from '../../lib/notifications'
import { Button, Notice } from '../ui'

/** „Amintește-mi”: notificări locale la deschidere și cu o oră înainte de închidere, până la vot. */
export function Reminders({ election: e, voted }: { election: Election; voted: boolean }) {
  const [active, setActive] = useState<boolean>()
  const [message, setMessage] = useState<{ tone: 'ok' | 'bad'; text: string }>()
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let cancelled = false
    hasReminders(e.id).then((value) => !cancelled && setActive(value))
    return () => {
      cancelled = true
    }
  }, [e.id])

  const upcoming = reminderTimes(e)
  if (!remindersSupported || voted || (upcoming.length === 0 && !active)) return null

  const toggle = async () => {
    setBusy(true)
    setMessage(undefined)
    try {
      if (active) {
        await cancelReminders(e.id)
        setActive(false)
      } else {
        const n = await scheduleReminders(e)
        setActive(n > 0)
        setMessage({ tone: 'ok', text: `Te anunț ${upcoming.map((r) => formatDateTime(r.at.toISOString())).join(' și ')}.` })
      }
    } catch (err) {
      setMessage({ tone: 'bad', text: errorMessage(err) })
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <Button title={active ? 'Anulează amintirile' : 'Amintește-mi să votez'} variant="secondary" onPress={toggle} loading={busy || active === undefined} />
      {message && <Notice tone={message.tone} text={message.text} />}
    </>
  )
}
