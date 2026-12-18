// Datele scrise de mână: numele și CNP-ul (cu cifra de control verificată). Nivelul de încredere e cel mai
// mic; scrutinele „doar NFC” cer apoi cartea electronică.

import { router, useLocalSearchParams } from 'expo-router'
import { useState } from 'react'
import { checkCnp } from '../../api'
import { Button, Field, Notice, Screen } from '../../components/ui'
import { setPendingIdentity } from '../../lib/pending-identity'
import { manualIdentity } from '../../lib/profile'
import { mono } from '../../lib/theme'
import { useSecureScreen } from '../../lib/secure-screen'

export default function ManualProfileScreen() {
  // CNP-ul, cheile și chitanța nu apar în capturi de ecran sau în lista aplicațiilor recente
  useSecureScreen()
  const params = useLocalSearchParams<{ upgrade?: string; from?: string }>()
  const [surname, setSurname] = useState('')
  const [givenNames, setGivenNames] = useState('')
  const [cnp, setCnp] = useState('')
  const check = checkCnp(cnp)
  const ready = surname.trim().length > 1 && givenNames.trim().length > 1 && check.ok

  const confirm = () => {
    setPendingIdentity(manualIdentity(surname, givenNames, cnp))
    router.push({ pathname: '/profil-nou/confirma', params })
  }

  return (
    <Screen footer={<Button title="Continuă" onPress={confirm} disabled={!ready} />}>
      <Notice text="Scrie datele exact ca pe buletin. La înscriere, serverul verifică CNP-ul în lista alegătorilor." />
      <Field label="Nume" value={surname} onChangeText={setSurname} autoCapitalize="characters" autoCorrect={false} placeholder="POPESCU" />
      <Field label="Prenume" value={givenNames} onChangeText={setGivenNames} autoCapitalize="characters" autoCorrect={false} placeholder="ANDREI" />
      <Field
        label="CNP"
        value={cnp}
        onChangeText={(v) => setCnp(v.replace(/\D/g, '').slice(0, 13))}
        keyboardType="number-pad"
        maxLength={13}
        placeholder="13 cifre"
        error={cnp.length === 13 && !check.ok ? check.reason : undefined}
        hint={check.ok ? 'CNP valid.' : 'Se verifică data nașterii și cifra de control.'}
        style={mono}
      />
    </Screen>
  )
}
