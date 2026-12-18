// „Confidențialitate”: ce date se citesc, ce rămâne pe telefon, ce primește serverul, pseudonimul CNP, criptarea, cât
// timp se păstrează și cum se șterg. Același text ca pe site (`PRIVACY_SECTIONS`, din @evoting/api).

import { View } from 'react-native'
import { PRIVACY_SECTIONS } from '../api'
import { Card, H1, H2, P, Screen } from '../components/ui'

export default function PrivacyScreen() {
  return (
    <Screen>
      <View style={{ gap: 6 }}>
        <H1>Confidențialitate</H1>
        <P muted>Ce date folosește aplicația, unde stau, cât timp se păstrează și cum le ștergi.</P>
      </View>
      {PRIVACY_SECTIONS.map((section) => (
        <Card key={section.title}>
          <H2>{section.title}</H2>
          {section.paragraphs.map((text) => (
            <P key={text}>{text}</P>
          ))}
        </Card>
      ))}
    </Screen>
  )
}
