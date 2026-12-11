// Ajutorul pentru citirea cipului, pentru cine o face prima dată: pașii în ordinea în care apar problemele
// (NFC-ul oprit, husa, locul antenei, mișcarea), un buton care deschide direct setările NFC și, la final,
// variantele fără cip. Se deschide din ecranul de citire, oricând, nu doar după o eroare.

import { router, useLocalSearchParams } from 'expo-router'
import { Linking, Platform } from 'react-native'
import { Button, Card, H2, LinkButton, Notice, P, Screen, Step } from '../../components/ui'

/** Setările NFC ale telefonului; dacă telefonul nu le are ca ecran separat, setările aplicației. */
function openNfcSettings() {
  if (Platform.OS !== 'android') return Linking.openSettings()
  return Linking.sendIntent('android.settings.NFC_SETTINGS').catch(() => Linking.openSettings())
}

export default function NfcHelpScreen() {
  const params = useLocalSearchParams<{ upgrade?: string; from?: string }>()
  return (
    <Screen footer={<Button title="Am înțeles, încerc din nou" onPress={() => router.back()} />}>
      <P>Citirea durează câteva secunde. Dacă nu merge din prima, încearcă pașii de mai jos, în ordine.</P>

      <Card>
        <H2>Înainte de citire</H2>
        <Step n={1} title="Pornește NFC-ul" text="Trage bara de sus a ecranului în jos și atinge „NFC”. Sau deschide setările de aici:" />
        <Button title="Deschide setările NFC" variant="secondary" onPress={openNfcSettings} />
        <Step n={2} title="Scoate husa" text="O husă groasă, cu magnet sau cu un card în ea, poate bloca semnalul." />
        <Step n={3} title="Pregătește codul CAN" text="Cele 6 cifre din colțul din dreapta-jos de pe fața buletinului." />
      </Card>

      <Card>
        <H2>În timpul citirii</H2>
        <Step n={4} title="Buletinul pe masă" text="Pune buletinul pe o suprafață plată, cu fața în sus, departe de obiecte de metal." />
        <Step
          n={5}
          title="Telefonul peste buletin"
          text="Așază telefonul cu spatele pe buletin. Antena NFC e de obicei la mijlocul spatelui, puțin sub camere."
        />
        <Step n={6} title="Caută locul" text="Dacă nu se întâmplă nimic, mută telefonul încet, câte un centimetru, până simți o vibrație." />
        <Step n={7} title="Ține-l nemișcat" text="După vibrație, nu mișca telefonul până apare ecranul următor (5–10 secunde)." />
      </Card>

      {params.upgrade ? (
        // adăugarea cipului la un profil existent: de obicei, pentru un scrutin care cere cartea electronică
        <Notice tone="neutral" text="Dacă tot nu merge, poți vota la secția de votare, pe hârtie: votul din aplicație e o variantă în plus, nu singura." />
      ) : (
        <>
          <Notice
            tone="neutral"
            text="Dacă tot nu merge, poți scana buletinul cu camera sau îl poți completa de mână. Unele scrutine cer însă cipul; la acelea poți vota oricând la secție, pe hârtie."
          />
          <LinkButton title="Scanează buletinul cu camera" onPress={() => router.replace({ pathname: '/profil-nou/scanare', params })} />
          <LinkButton title="Completează datele de mână" onPress={() => router.replace({ pathname: '/profil-nou/manual', params })} />
        </>
      )}
    </Screen>
  )
}
