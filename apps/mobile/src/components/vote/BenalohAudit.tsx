import * as Clipboard from 'expo-clipboard'
import { useState } from 'react'
import { Text } from '../ui/Text'
import { auditBallot, type EncryptedBallot } from '@evoting/crypto'
import { electionParams, type Election } from '../../api'
import { candidateLabel } from '../../lib/format'
import { makeStyles, useTheme } from '../../lib/theme'
import { Button, Card, H1, H2, Notice, P, Screen } from '../ui'

/**
 * Provocarea Benaloh: aplicația dezvăluie r-urile buletinului, iar oricine poate
 * recripta opțiunea declarată și compara. Buletinul auditat nu se mai trimite.
 */
export function BenalohAudit({ election, audited, onDone }: { election: Election; audited: EncryptedBallot; onDone: () => void }) {
  const styles = useStyles()
  const { colors } = useTheme()
  const [copied, setCopied] = useState(false)
  const params = electionParams(election)
  const local = auditBallot(params, audited.ballot.ciphertexts, audited.secrets)
  // cu mai multe scrutine pe buletin, câte o opțiune declarată în fiecare
  const declared = (audited.secrets.choices ?? [audited.secrets.choice]).map((p) => election.candidates.find((c) => c.position === p))
  const data = JSON.stringify({ electionId: election.id, ciphertexts: audited.ballot.ciphertexts, secrets: audited.secrets })

  const copy = async () => {
    await Clipboard.setStringAsync(data)
    setCopied(true)
  }

  return (
    <Screen>
      <H1>Auditul buletinului</H1>
      <P>
        Ca să-ți dovedească că a criptat exact ce ai ales, aplicația dezvăluie numerele aleatoare folosite la criptare. Cu ele, oricine poate reface criptarea:
        lipește datele în pagina „Audit buletin” a site-ului sau în verificatorul independent, pe alt dispozitiv.
      </P>
      <Card style={{ borderColor: local.ok ? colors.okLine : colors.badLine }}>
        <H2>Verificare locală</H2>
        <Text style={styles.meta}>
          {declared.length > 1 ? 'Opțiuni declarate' : 'Opțiune declarată'}: {declared.map((c) => (c ? candidateLabel(c) : '?')).join(', ')}
        </Text>
        <Text style={[styles.name, { color: local.ok ? colors.ok : colors.bad }]}>{local.ok ? 'Criptotextele corespund opțiunii' : local.reason}</Text>
      </Card>
      <Button title={copied ? 'Copiat' : 'Copiază datele de audit'} variant="secondary" onPress={copy} />
      <Notice
        tone="warn"
        text="Datele de audit dezvăluie opțiunea aleasă: nu le trimite altcuiva. Buletinul auditat nu se mai trimite; votul se criptează din nou, cu numere noi."
      />
      <Button title="Am verificat: criptează din nou" onPress={onDone} />
    </Screen>
  )
}

const useStyles = makeStyles((colors) => ({
  name: { fontSize: 17, fontWeight: '600', color: colors.ink },
  meta: { fontSize: 13, color: colors.muted, lineHeight: 18 },
}))
