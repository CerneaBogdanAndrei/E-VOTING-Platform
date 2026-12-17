// Datele citite, înainte de salvare: alegătorul confirmă că sunt ale lui și corecte.

import { router, useLocalSearchParams } from 'expo-router'
import { useState } from 'react'
import { View } from 'react-native'
import { ChipStatus } from '../../components/identity/ChipStatus'
import { IdentityCard } from '../../components/identity/IdentityCard'
import { Button, H1, Notice, P, Screen } from '../../components/ui'
import { clearPendingIdentity, pendingIdentity } from '../../lib/pending-identity'
import { useProfile } from '../../lib/profile'
import { useSecureScreen } from '../../lib/secure-screen'

export default function ConfirmIdentityScreen() {
  // CNP-ul, cheile și chitanța nu apar în capturi de ecran sau în lista aplicațiilor recente
  useSecureScreen()
  const { upgrade, from } = useLocalSearchParams<{ upgrade?: string; from?: string }>()
  const { identity: current, saveIdentity } = useProfile()
  const [identity] = useState(pendingIdentity)
  const [busy, setBusy] = useState(false)

  if (!identity) {
    return (
      <Screen footer={<Button title="Înapoi" onPress={() => router.back()} />}>
        <Notice tone="warn" text="Nu există date citite. Citește din nou buletinul." />
      </Screen>
    )
  }

  // actualizarea profilului (de exemplu cu cipul) se face doar cu buletinul aceleiași persoane
  const otherPerson = !!upgrade && !!current && current.cnp !== identity.cnp

  const save = async () => {
    setBusy(true)
    await saveIdentity(identity)
    clearPendingIdentity()
    if (upgrade) {
      if (from) router.dismissTo({ pathname: '/scrutin/[id]', params: { id: from } })
      else router.dismissTo('/profil')
    } else router.replace('/profil-nou/securitate')
  }

  return (
    <Screen
      footer={
        <>
          <Button title="Da, datele sunt corecte" onPress={save} loading={busy} disabled={otherPerson} />
          <Button title="Citește din nou" variant="secondary" onPress={() => router.back()} />
        </>
      }
    >
      <View style={{ gap: 6 }}>
        <H1>{upgrade ? 'Buletinul tău, verificat' : 'Sunt datele tale?'}</H1>
        <P muted>Verifică numele și CNP-ul. Se păstrează criptat, doar pe acest telefon, și le poți șterge oricând din Profil.</P>
      </View>
      <IdentityCard identity={identity} revealCnp />
      {otherPerson && (
        <Notice tone="bad" text="Acest buletin e al altei persoane decât cea din profil. Pentru alt alegător, șterge întâi profilul (din Profil)." />
      )}
      {identity.source === 'nfc' && <Notice tone="ok" text="Datele vin de pe cip și sunt semnate de stat: serverul le verifică la fiecare înscriere." />}
      {identity.chip && <ChipStatus evidence={identity.chip.evidence} />}
    </Screen>
  )
}
