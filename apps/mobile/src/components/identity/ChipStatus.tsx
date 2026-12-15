// Originalitatea cipului: ce a aflat telefonul la citire (Chip Authentication sau Active Authentication),
// pe înțeles, cu detaliile tehnice la cerere (grupurile de date și protocoalele, utile când un buletin nu
// oferă verificarea sau ea nu reușește).

import { View } from 'react-native'
import { chipSummary, type ChipEvidence } from '../../api'
import { Details, LinkButton, Notice } from '../ui'
import { Text } from '../ui/Text'
import { makeStyles } from '../../lib/theme'

export function ChipStatus({ evidence, onReadAgain }: { evidence: ChipEvidence | undefined; onReadAgain?: () => void }) {
  const styles = useStyles()
  const summary = chipSummary(evidence)
  // după o citire reușită nu e nimic de refăcut; altfel citirea din nou poate aduce verificarea
  const canRetry = !!onReadAgain && summary.tone !== 'ok' && !(evidence && summary.tone === 'neutral')
  return (
    <View style={styles.wrap}>
      <Notice tone={summary.tone} text={`${summary.title}. ${summary.text}`} />
      {canRetry && <LinkButton title="Citește din nou cipul" onPress={onReadAgain} />}
      {summary.details.length > 0 && (
        <Details title="Detalii tehnice despre cip">
          {summary.details.map((line) => (
            <Text key={line} style={styles.line}>
              {line}
            </Text>
          ))}
        </Details>
      )}
    </View>
  )
}

const useStyles = makeStyles((colors) => ({
  wrap: { gap: 8 },
  line: { fontSize: 13, lineHeight: 19, color: colors.ink2 },
}))
