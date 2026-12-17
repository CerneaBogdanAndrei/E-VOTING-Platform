import { ACTIVE_AUTHENTICATION_TEXT, thresholdLabel, type Election } from '../../../api'
import { ContestList, Hash } from '../../../components/ui'

/**
 * Parametrii publici: cheia scrutinului, ordinea opțiunilor, felul înregistrării, cheile trustees (și, la
 * t-din-n, cheile lor de verificare), politica de revot și cheia autorității de înregistrare.
 */
export function ParametersTab({ election }: { election: Election }) {
  const t = election.threshold
  return (
    <section className="section grid-2">
      <div className="card">
        <h3>Cheia scrutinului</h3>
        <p className="hint">
          Y = Y₁ + Y₂ + … + Yₙ: se criptează cu ea. Decriptarea cere {thresholdLabel(t, election.trustees.length)}
          {t === null ? '.' : ', fiecare cu partea lui din cheie, obținută prin generarea distribuită (angajamente Feldman).'}
        </p>
        {election.publicKey ? <Hash value={election.publicKey} head={16} tail={12} /> : <span className="muted">Încă negenerată</span>}
        <h3 className="mt">Opțiunile, în ordinea din vectorul de vot</h3>
        <ContestList election={election} />
        <h3 className="mt">Politica de vot</h3>
        <p className="hint">
          {election.allowRevote
            ? 'Ultimul vot contează: un alegător poate vota din nou (de exemplu după ce a fost forțat), iar la numărare intră doar ultimul lui buletin. Toate buletinele rămân pe board.'
            : 'Un singur vot per alegător: primul vot e definitiv.'}
        </p>
      </div>
      <div className="card">
        <h3>Trustees</h3>
        <ul className="list-plain">
          {election.trustees.map((x) => (
            <li key={x.id} className="trustee">
              <span>{x.name}</span>
              {x.publicKeyShare ? <Hash value={x.publicKeyShare} /> : <span className="muted small">fără cheie</span>}
            </li>
          ))}
        </ul>
        {t !== null && (
          <>
            <h3 className="mt">Cheile de verificare Y′ⱼ (t-din-n)</h3>
            <p className="hint">Calculate public din angajamentele tuturor; cu ele se verifică decriptarea parțială a fiecărui trustee.</p>
            <ul className="list-plain">
              {election.trustees.map((x) => (
                <li key={x.id} className="trustee">
                  <span>{x.name}</span>
                  {x.verificationKey ? (
                    <Hash value={x.verificationKey} />
                  ) : (
                    <span className="muted small">{x.dkg ? 'așteaptă confirmările' : 'așteaptă părțile'}</span>
                  )}
                </li>
              ))}
            </ul>
          </>
        )}
        <h3 className="mt">Autoritatea de înregistrare</h3>
        <p className="hint">
          {election.registrarPublicKey
            ? 'Fiecare credential înregistrat e semnat de autoritatea de înregistrare, separată de urnă; verificatorul public cere semnătura. Cheia ei publică:'
            : 'Scrutinul nu are o autoritate de înregistrare separată: lista credentialelor e garantată doar de server.'}
        </p>
        {election.registrarPublicKey && <Hash value={election.registrarPublicKey} head={16} tail={12} />}
        <h3 className="mt">Înregistrarea alegătorilor</h3>
        <p className="hint">
          {election.requireNfc
            ? `Doar cu cartea electronică (NFC): datele de pe cip, semnate de stat, verificate de server (Passive Authentication). Scanarea optică e refuzată. Active Authentication: ${ACTIVE_AUTHENTICATION_TEXT[election.activeAuthentication]}.`
            : 'Cu scanarea optică a buletinului (OCR, nivel „optic”) sau cu citirea cipului cărții electronice (NFC, nivel „criptografic”).'}
        </p>
      </div>
    </section>
  )
}
