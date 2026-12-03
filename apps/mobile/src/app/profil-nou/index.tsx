// Crearea profilului: cum citim buletinul. Cartea electronică (cip) e recomandată: datele sunt semnate de stat.

import { router } from 'expo-router'
import { StyleSheet, Text, View } from 'react-native'
import { Card, H1, P, Screen, Tag } from '../../components/ui'
import { nfcModule } from '../../lib/native'
import { colors } from '../../lib/theme'

export default function NewProfileScreen() {
  return (
    <Screen>
      <View style={{ gap: 6 }}>
        <H1>Cum îți citim buletinul?</H1>
        <P muted>O singură dată. Datele rămân criptate pe acest telefon și se folosesc doar ca să te înscrii la scrutine.</P>
      </View>

      <Option
        title="Cartea electronică (CEI)"
        text="Apropii telefonul de buletin și datele se citesc de pe cip. Sunt semnate digital de stat, deci nu pot fi falsificate."
        tags={[{ label: 'Recomandat', tone: 'ok' }, ...(nfcModule ? [] : [{ label: 'Doar în aplicația instalată', tone: 'neutral' as const }])]}
        onPress={() => router.push('/profil-nou/nfc')}
      />
      <Option
        title="Scanează buletinul"
        text="Pentru orice carte de identitate: camera citește rândurile de jos, cele cu „<<<” (zona MRZ)."
        onPress={() => router.push('/profil-nou/scanare')}
      />
      <Option
        title="Introdu datele de mână"
        text="Numele și CNP-ul, dacă nu poți scana acum. Unele scrutine cer cartea electronică; o poți adăuga oricând din Profil."
        onPress={() => router.push('/profil-nou/manual')}
      />

      <Text style={styles.privacy}>
        Aplicația nu citește poza și adresa. CNP-ul nu ajunge în clar pe server: acolo se păstrează doar o amprentă criptografică a lui.
      </Text>
    </Screen>
  )
}

function Option({ title, text, tags = [], onPress }: { title: string; text: string; tags?: { label: string; tone: 'ok' | 'neutral' }[]; onPress: () => void }) {
  return (
    <Card onPress={onPress}>
      <View style={styles.optionHead}>
        <Text style={styles.optionTitle}>{title}</Text>
        <Text style={styles.chevron}>›</Text>
      </View>
      <Text style={styles.optionText}>{text}</Text>
      {tags.length > 0 && (
        <View style={styles.tags}>
          {tags.map((t) => (
            <Tag key={t.label} label={t.label} tone={t.tone} />
          ))}
        </View>
      )}
    </Card>
  )
}

const styles = StyleSheet.create({
  optionHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  optionTitle: { fontSize: 17, fontWeight: '700', color: colors.ink },
  optionText: { fontSize: 14, lineHeight: 20, color: colors.ink2 },
  chevron: { fontSize: 26, color: colors.line2, marginTop: -4 },
  tags: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  privacy: { fontSize: 13, lineHeight: 19, color: colors.muted, paddingHorizontal: 4 },
})
