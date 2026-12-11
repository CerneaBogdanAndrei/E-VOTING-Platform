// Cum funcționează și de ce e sigur: explicațiile pentru alegător, pe înțeles, cu detaliile tehnice la cerere.

import { View } from 'react-native'
import { SMALL_TEXT_SCALE, Text } from '../components/ui/Text'
import { Card, Details, H1, P, Screen } from '../components/ui'
import { makeStyles } from '../lib/theme'

const TOPICS: { title: string; text: string; tech: string }[] = [
  {
    title: 'Te identifici cu buletinul, nu cu o parolă',
    text: 'Profilul e chiar buletinul tău, citit o dată și păstrat criptat pe telefon. Cu cartea electronică, datele de pe cip sunt semnate de stat și nu pot fi falsificate.',
    tech: 'Citirea cipului: PACE cu CAN, apoi DG1 și SOD (ICAO 9303). Serverul verifică SOD-ul până la certificatele CSCA ale României (Passive Authentication) și păstrează doar HMAC(CNP), nu CNP-ul.',
  },
  {
    title: 'O cheie nouă la fiecare scrutin',
    text: 'La înscriere, telefonul își face o pereche de chei doar pentru acel scrutin. Cheia secretă nu pleacă niciodată de pe telefon, iar cu ea se semnează votul.',
    tech: 'Credential Ed25519 generat pe telefon; o autoritate de înregistrare separată semnează cheia publică, iar urna acceptă doar buletine semnate cu un credential semnat de ea.',
  },
  {
    title: 'Votul e secret',
    text: 'Alegerea se criptează pe telefon înainte să plece. Serverul primește doar date criptate, plus dovezi matematice că votul e valid, fără să afle ce conține.',
    tech: 'ElGamal exponențial pe ristretto255, câte un criptotext per opțiune; o dovadă disjunctivă pentru fiecare (criptează 0 sau 1) și o dovadă Chaum-Pedersen că suma e 1, toate neinteractive (Fiat-Shamir).',
  },
  {
    title: 'Nimeni nu poate număra singur',
    text: 'Cheia de decriptare e împărțită între mai mulți membri independenți (trustees). Se decriptează doar totalul voturilor, niciodată un vot individual, și doar împreună.',
    tech: 'Cheie distribuită (n din n, sau t din n cu Pedersen/Feldman), decriptări parțiale cu dovezi Chaum-Pedersen, combinate cu coeficienți Lagrange.',
  },
  {
    title: 'Verifici singur',
    text: 'Codul de urmărire îți arată votul în registrul public. Oricine poate descărca registrul și recalcula rezultatul, fără să aibă încredere în server.',
    tech: 'Registru append-only cu lanț de hash-uri SHA-256; verificatorul independent (CLI și site) refăce toate dovezile, agregatul și rezultatul. Auditul Benaloh verifică, opțional, chiar criptarea de pe telefon.',
  },
]

export default function AboutScreen() {
  const styles = useStyles()
  return (
    <Screen>
      <View style={{ gap: 6 }}>
        <H1>Cum funcționează</H1>
        <P muted>Cinci idei care fac votul de pe telefon secret și, în același timp, verificabil de oricine.</P>
      </View>
      {TOPICS.map((t, i) => (
        <Card key={t.title}>
          <View style={styles.head}>
            <Text style={styles.num} maxFontSizeMultiplier={SMALL_TEXT_SCALE}>
              {i + 1}
            </Text>
            <Text style={styles.title}>{t.title}</Text>
          </View>
          <P>{t.text}</P>
          <Details>
            <P muted>{t.tech}</P>
          </Details>
        </Card>
      ))}
      <P muted>
        Ce rămâne pe telefon: profilul (buletinul), cheile de vot și chitanțele, criptate cu o cheie din Android Keystore. Opțiunea aleasă nu se păstrează
        nicăieri.
      </P>
    </Screen>
  )
}

const useStyles = makeStyles((colors) => ({
  head: { flexDirection: 'row', gap: 10, alignItems: 'center' },
  num: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: colors.accentSoft,
    color: colors.accent2,
    fontWeight: '800',
    textAlign: 'center',
    lineHeight: 26,
  },
  title: { flex: 1, fontSize: 16, fontWeight: '700', color: colors.ink },
}))
