// Licențele: a aplicației (MIT) și ale componentelor pe care le conține: bibliotecile pentru cip (JMRTD, SCUBA,
// sub LGPL), fonturile (OFL) și pachetele npm din bundle. Datele sunt generate de scripts/third-party-licenses.mjs
// (lib/licente.generated.ts); lista completă, cu serverul și site-ul, e în THIRD_PARTY_LICENSES.md din proiect.

import { View } from 'react-native'
import { Card, Details, H1, H2, P, Screen } from '../components/ui'
import { Text } from '../components/ui/Text'
import { LICENSES } from '../lib/licente.generated'
import { makeStyles, mono } from '../lib/theme'

export default function LicensesScreen() {
  const styles = useStyles()
  const { native, fonts, packages, texts } = LICENSES
  return (
    <Screen>
      <View style={{ gap: 6 }}>
        <H1>Licențe</H1>
        <P muted>Aplicația e software liber, sub licența MIT. Conține componente ale altor autori, fiecare cu licența lui, listate mai jos.</P>
      </View>

      <Card>
        <H2>Vot verificabil</H2>
        <P muted>Licența MIT</P>
        <Details title="Textul licenței">
          <LicenseText text={LICENSES.project} />
        </Details>
      </Card>

      <Card>
        <H2>Biblioteci pentru cip și cameră</H2>
        {native.map((n) => (
          <View key={n.name} style={styles.item}>
            <Text style={styles.name}>
              {n.name}
              {n.version ? ` ${n.version}` : ''}
            </Text>
            <Text style={styles.meta}>
              {n.license}. {n.use}.
            </Text>
            <Text style={styles.meta}>{n.copyright}</Text>
            <Text style={styles.link}>{n.url}</Text>
          </View>
        ))}
        <P muted>
          JMRTD și SCUBA sunt sub GNU LGPL, versiunea 2.1 sau orice versiune ulterioară; aplicația le folosește nemodificate, iar sursele lor sunt publice la
          adresele de mai sus.
        </P>
        {LICENSES.lgpl && (
          <Details title="GNU LGPL 2.1, textul integral">
            <LicenseText text={LICENSES.lgpl} />
          </Details>
        )}
        {LICENSES.bouncyCastle && (
          <Details title="Licența Bouncy Castle">
            <LicenseText text={LICENSES.bouncyCastle} />
          </Details>
        )}
      </Card>

      <Card>
        <H2>Fonturi</H2>
        <Text style={styles.name}>{fonts.name}</Text>
        <Text style={styles.meta}>SIL Open Font License 1.1</Text>
        {fonts.copyright.map((c) => (
          <Text key={c} style={styles.meta}>
            {c}
          </Text>
        ))}
        <Details title="SIL OFL 1.1, textul integral">
          <LicenseText text={fonts.text} />
        </Details>
      </Card>

      <Card>
        <H2>Pachete ({packages.length})</H2>
        {packages.map((p) => (
          <View key={`${p.name}@${p.version}`} style={styles.item}>
            <Text style={styles.name}>
              {p.name} {p.version}
            </Text>
            <Text style={styles.meta}>{p.license}</Text>
            {p.copyright.map((c) => (
              <Text key={c} style={styles.meta}>
                {c}
              </Text>
            ))}
          </View>
        ))}
      </Card>

      <Card>
        <H2>Textele licențelor</H2>
        <P muted>Textul standard al fiecărei licențe din lista de pachete; diferă de la un pachet la altul doar nota de copyright, afișată mai sus.</P>
        {Object.entries(texts).map(([license, text]) => (
          <Details key={license} title={license}>
            <LicenseText text={text} />
          </Details>
        ))}
      </Card>
    </Screen>
  )
}

function LicenseText({ text }: { text: string }) {
  const styles = useStyles()
  return (
    <Text style={styles.text} selectable>
      {text}
    </Text>
  )
}

const useStyles = makeStyles((colors) => ({
  item: { gap: 2, paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: colors.line },
  name: { fontSize: 15, fontWeight: '600', color: colors.ink },
  meta: { fontSize: 13, lineHeight: 18, color: colors.muted },
  link: { fontSize: 13, color: colors.accent2 },
  text: { ...mono, fontSize: 11, lineHeight: 16, color: colors.ink },
}))
