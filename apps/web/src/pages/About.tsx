import { Link } from 'react-router'
import { resetDemo, server } from '../api'
import { LICENSES } from '../lib/licente.generated'
import { usePageTitle } from '../lib/usePageTitle'

/** Explicația publică a sistemului, pentru alegători și observatori. */
export function About() {
  usePageTitle('Cum funcționează')
  return (
    <article className="prose">
      <h1>Cum funcționează votul verificabil</h1>
      <p className="lead">
        Votul se criptează pe telefonul alegătorului, totul se publică criptat, voturile se adună fără să fie decriptate individual și se decriptează doar
        totalul. Oricine poate verifica matematic că nimeni <span className="nowrap">n-a trișat</span>.
      </p>

      <h2>1. Configurarea</h2>
      <p>
        Comisia creează scrutinul și importă lista alegătorilor eligibili. Serverul păstrează doar <code className="nowrap">HMAC-SHA256(k, CNP)</code>, cu o
        cheie k care nu se află în baza de date, deci lista nu dezvăluie niciun CNP. Fiecare trustee (de exemplu trei membri ai comisiei) își generează local o
        cheie secretă xᵢ și publică doar Yᵢ = xᵢG. Cheia scrutinului e suma lor:
      </p>
      <span className="formula">Y = Y₁ + Y₂ + … + Yₙ = (x₁ + x₂ + … + xₙ)·G</span>
      <p>
        Pentru decriptare e nevoie de toți trustees sau, dacă comisia alege un prag „t din n”, de oricare t dintre ei (cheia se împarte atunci distribuit,
        Pedersen/Feldman). Niciunul singur nu poate afla nimic.
      </p>

      <h2>2. Înregistrarea</h2>
      <p>
        Alegătorul își scanează buletinul (zona MRZ, citită prin OCR și validată cu cifrele de control) sau citește cipul cărții electronice de identitate prin
        NFC, o singură dată, în profilul din aplicație. La NFC, serverul verifică semnătura statului pe datele cipului (Passive Authentication). La fiecare
        scrutin, telefonul generează o pereche de chei de credential; autoritatea de înregistrare leagă cheia publică de HMAC-ul CNP-ului și o semnează, o
        singură dată per persoană.
      </p>

      <h2>3. Votul</h2>
      <p>Pentru fiecare candidat, aplicația criptează 1 (ales) sau 0 (neales), cu un număr aleator r nou de fiecare dată:</p>
      <span className="formula">Enc(m) = (A, B) = (r·G, m·G + r·Y)</span>
      <p>
        Alături atașează dovezi zero-knowledge: fiecare criptotext conține 0 sau 1, iar suma lor e exact 1. Serverul află astfel că votul e valid, dar nu și pe
        cine ai votat. Buletinul e semnat cu cheia de credential. Înainte de trimitere poți cere un audit (provocarea Benaloh): aplicația dezvăluie r, iar un
        verificator independent confirmă că s-a criptat opțiunea aleasă; buletinul auditat se aruncă și votul se recriptează.
      </p>

      <h2>4. Registrul public (bulletin board)</h2>
      <p>
        Fiecare buletin intră într-un registru public în care se poate doar adăuga (append-only); fiecare intrare conține hash-ul celei anterioare, deci orice
        modificare rupe lanțul. Primești codul de urmărire (hash-ul intrării tale) cu care îți găsești buletinul în tab-ul „Registrul public” de pe pagina
        scrutinului (toate scrutinele sunt pe <Link to="/">pagina de start</Link>). Lângă cod apare și amprenta lui de culoare, aceeași ca pe chitanța din
        aplicație.
      </p>

      <h2>5. Numărarea homomorfă</h2>
      <p>Adunând criptotextele tuturor buletinelor pentru un candidat se obține criptarea numărului lui de voturi, fără a decripta niciun vot:</p>
      <span className="formula">(Aⱼ, Bⱼ) = (ΣAₖⱼ, ΣBₖⱼ) = Enc(Tⱼ)</span>
      <p>
        Fiecare trustee publică Dᵢⱼ = xᵢ·Aⱼ cu o dovadă că a folosit cheia lui. Din TⱼG = Bⱼ − ΣDᵢⱼ, totalul Tⱼ se află prin baby-step giant-step, fiind cel
        mult numărul de alegători.
      </p>

      <h2>6. Verificarea publică</h2>
      <p>
        Oricine descarcă registrul și reface: lanțul de hash-uri, semnăturile, dovezile fiecărui buletin, agregatul și decriptarea. E verificabilitate
        end-to-end: votul e criptat cum ai vrut, înregistrat cum l-ai trimis și numărat cum a fost înregistrat. Tab-ul „Verificare publică” de pe pagina
        fiecărui scrutin rulează verificatorul direct în browser.
      </p>

      <h2>Limitări asumate</h2>
      <ul>
        <li>Constrângerea și cumpărarea voturilor: cineva te poate obliga să votezi de față cu el. Helios are aceeași limită.</li>
        <li>Telefonul alegătorului e de încredere; provocarea Benaloh reduce riscul unei aplicații compromise, dar nu îl elimină.</li>
        <li>
          Autoritatea de înregistrare și urna pot rula separat, ca în Belenios; dacă aceeași organizație le controlează pe amândouă, protecția împotriva
          voturilor adăugate de server rămâne parțială.
        </li>
      </ul>

      <h2 id="demonstratie">Modul demonstrativ</h2>
      {server.kind === 'local' ? (
        <>
          <p>
            Site-ul rulează acum cu serverul integrat: același backend (aceleași reguli și aceeași criptografie) funcționează direct în browser, iar datele se
            păstrează în acest browser. În caseta de demonstrație din panoul comisiei, trustees și alegătorii de test fac ce ar face CLI-ul trustee și aplicația
            de telefon. Pentru o instalare reală, site-ul se construiește cu adresa serverului (VITE_API_URL), iar comisia intră cu token-ul ei.
          </p>
          <button type="button" className="btn" onClick={resetDemo}>
            Reîncepe demonstrația (scrutine noi, cu datele de azi)
          </button>
        </>
      ) : (
        <p>
          Site-ul e legat de serverul <code>{server.url}</code>. Fără VITE_API_URL, același site pornește în modul demonstrativ, cu serverul integrat în
          browser.
        </p>
      )}

      <h2 id="licente">Licențe</h2>
      <p>
        Proiectul e software liber, sub licența MIT. Site-ul conține componente ale altor autori: fonturile {LICENSES.fonts.name} (SIL Open Font License 1.1) și{' '}
        {LICENSES.packages.length} pachete npm, cu licențele de mai jos. Lista completă, cu serverul și aplicația mobilă (inclusiv bibliotecile pentru cip, sub
        LGPL), e în fișierul THIRD_PARTY_LICENSES.md din proiect.
      </p>
      <div className="licenses">
        <details>
          <summary>Vot verificabil: licența MIT</summary>
          <pre>{LICENSES.project}</pre>
        </details>
        <details>
          <summary>Fonturile: SIL Open Font License 1.1</summary>
          <pre>{LICENSES.fonts.text}</pre>
        </details>
        <details>
          <summary>Pachetele ({LICENSES.packages.length})</summary>
          <ul>
            {LICENSES.packages.map((p) => (
              <li key={`${p.name}@${p.version}`}>
                <strong>
                  {p.name} {p.version}
                </strong>
                , {p.license}
                {p.copyright.length > 0 && <span className="muted">. {p.copyright.join(' ')}</span>}
              </li>
            ))}
          </ul>
        </details>
        {Object.entries(LICENSES.texts).map(([license, text]) => (
          <details key={license}>
            <summary>Textul licenței {license}</summary>
            <pre>{text}</pre>
          </details>
        ))}
      </div>
    </article>
  )
}
