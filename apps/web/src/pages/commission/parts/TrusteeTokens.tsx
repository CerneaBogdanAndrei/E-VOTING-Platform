import { server, type Election, type TrusteeToken } from '../../../api'
import { CopyButton } from '../../../components/ui'
import { keygenCommand, tokensFile } from '../../../lib/trusteeTokens'
import { KeyCeremony } from './KeyCeremony'

/**
 * Comenzile trustees, afișate după crearea scrutinului. Serverul păstrează doar hash-ul token-urilor, deci
 * pagina le ține în acest tab (și după reîncărcare) până când comisia confirmă că le-a transmis.
 */
export function TrusteeTokens({
  election,
  tokens,
  onDone,
  onKeysReady,
}: {
  election: Election
  tokens: TrusteeToken[]
  onDone: () => void
  onKeysReady: () => void
}) {
  const base = server.kind === 'remote' ? server.url : 'http://localhost:3000'

  const download = () => {
    const url = URL.createObjectURL(new Blob([tokensFile(base, election.id, election.title, tokens)], { type: 'text/plain;charset=utf-8' }))
    const a = document.createElement('a')
    a.href = url
    a.download = `${election.id}-tokenuri-trustees.txt`
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="card card-warn">
      <h3>Token-urile trustees: singura copie</h3>
      <p className="hint">
        Serverul păstrează doar hash-ul lor și nu le mai poate arăta. Trimite fiecărui trustee comanda lui, pe un canal separat; același token îi trebuie și la
        decriptare. Trustee-ul își generează cheia local; cheia secretă nu ajunge niciodată pe server. Comanda publică întâi angajamentul cheii și așteaptă
        angajamentele celorlalți, apoi trimite cheia. Token-urile rămân afișate în acest tab, și după reîncărcare, până apeși „Am transmis token-urile”.
        {server.kind === 'local' && ' În modul demonstrativ, folosește „Trustees își generează cheile” din caseta de demonstrație de mai jos.'}
      </p>
      {tokens.map((t) => {
        const command = keygenCommand(base, election.id, t)
        return (
          <div key={t.trusteeId} className="cmd">
            <div className="cmd-head">
              <strong>{t.name}</strong>
              <CopyButton text={command} label="Copiază comanda" />
            </div>
            <code className="mono">{command}</code>
          </div>
        )
      })}
      <KeyCeremony election={election} tokens={tokens} onDone={onKeysReady} />
      <div className="row gap-s mt-s">
        <button type="button" className="btn" onClick={download}>
          Descarcă comenzile (.txt)
        </button>
        <button type="button" className="btn btn-primary" onClick={onDone}>
          Am transmis token-urile, ascunde-le
        </button>
      </div>
    </div>
  )
}
