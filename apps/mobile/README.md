# @evoting/mobile

Aplicația alegătorului, gata de folosit singură: un profil din buletin (citit o dată, prin NFC de pe cip, cu camera sau de mână; fără cont și parolă), blocarea cu amprentă, față sau PIN, înscrierea la fiecare scrutin dintr-o atingere, vot criptat pe telefon, provocarea Benaloh, verificarea votului în registrul public și „Voturile mele” cu chitanțele. Pornește cu serverul integrat (același backend, cu datele pe telefon); serverul instituției se alege din Profil → Server. Expo SDK 57 + React Native 0.86 + Expo Router, cu două module native Kotlin.

```bash
cd apps/mobile && npm ci               # instalare separată de restul monorepo-ului (Expo cere propria versiune de React)
npm run typecheck                      # verificarea tipurilor (construiește întâi pachetele comune)
npm test                               # 33 de teste (jest-expo, React Native Testing Library), pe serverul integrat
python scripts/iconite.py              # redesenează iconițele din assets/ (Python cu Pillow)
```

`npm test` și `npm run typecheck` construiesc singure pachetele comune (`packages/crypto`, `packages/api`) înainte, deci aplicația nu mai poate vedea o versiune veche a lor.

## Pe telefon: APK-ul construit de GitHub

Aplicația se încearcă doar ca APK, construit pe serverele GitHub (`.github/workflows/android-apk.yml`), cu tot ce are aplicația reală: cipul (NFC), camera (OCR), amprenta, iconița. Expo Go nu se mai folosește (din 15 decembrie): nu avea modulele native și cerea aceeași versiune de SDK ca Magazin Play.

1. La fiecare push care schimbă aplicația sau pachetele comune, GitHub construiește APK-ul singur (~15 minute; se poate porni și manual: Actions → Android APK → Run workflow).
2. Pe telefon deschizi link-ul fix: `https://github.com/CerneaBogdanAndrei/E-VOTING-Platform/releases/download/apk/vot-verificabil.apk`. Prima dată, Android cere permisiunea de a instala aplicații din browser.
3. Instalezi peste versiunea veche: profilul și voturile rămân pe telefon. Dacă Android refuză actualizarea („aplicația nu a fost instalată”), dezinstalezi întâi versiunea veche; atunci profilul se face din nou.

Notele Release-ului „apk” spun din ce commit și de pe ce branch e construit. `EXPO_PUBLIC_API_URL` (sau `api_url` la construirea manuală) dă doar serverul implicit; pe telefon, IP-ul calculatorului din rețea (`http://192.168.1.20:3000`), nu `localhost`. Fără HTTPS se acceptă doar adrese din rețeaua locală. Pornirea pe un emulator, cu jurnalul și o captură de ecran, o face `.github/workflows/android-emulator.yml`.

## Structura

| Folder / fișier | Ce conține |
| --- | --- |
| `assets/`, `scripts/iconite.py` | Iconița (urna cu buletinul bifat), iconița adaptivă Android, logo-ul din aplicație, favicon-ul; scriptul care le desenează; `fonts/` (Atkinson Hyperlegible Next și Mono, licența OFL). |
| `app.json`, `app.config.js`, `metro.config.js`, `plugins/` | Configurarea Expo (și deblocarea cu amprentă/față; `versionCode` calculat din versiune în `app.config.js`), Metro (urmărește și `packages/`), pluginurile Android: împachetarea, HTTP în rețeaua locală și semnarea release-ului doar cu cheia proprie (`with-release-signing.js`, variabilele `ANDROID_KEYSTORE_PATH`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`). |
| `src/app/` | Ecranele (Expo Router): `index.tsx` (pornirea), `bun-venit.tsx`, `profil-nou/` (cum citim buletinul, `nfc`, `ajutor-nfc`, `scanare`, `manual`, `confirma`, `securitate`), `(tabs)/` (`scrutine`, `voturi`, `profil`), `confidentialitate.tsx`, `scrutin/[id]/` (`index` cu înscrierea automată, `cip` cu înscrierea la „doar NFC”, cipul semnând provocarea serverului, `vot` cu verificarea alegerii, `confirmare` cu verificarea automată, `verifica`), `setari/server.tsx`, `despre.tsx`, `masuratori.tsx`, `licente.tsx`, `_layout.tsx`. |
| `src/components/ui/` | `Screen` (cu butoanele fixate jos), `Card`, `Button`, `Tag`, `Notice`, `Field`, `Typography` (`Display`, `H1`, `H2`, `P`), `Text`/`TextInput` (fontul), `CheckMark`, `Segmented`, `Loading`, `Icon`, `Layout.tsx` (`Section`, `Row`, `SwitchRow`, `Details`, `Footer`, `Step`, `Chevron`), `Motion.tsx` (`FadeIn`, `usePressScale`, `Meter`, `PulseDot`, `useReducedMotion`). |
| `src/components/election/` | `ElectionCard` și `VoteNowCard`, `ProgressSteps`, `PrimaryAction` (`actionPlan`), `CandidateList`, `ResultCard`, `Turnout`, `Reminders`. |
| `src/components/identity/` | `IdentityCard`, `ChipStatus` (originalitatea cipului: Chip Authentication sau Active Authentication, cu detaliile tehnice), `MrzSummary`, `KeyValueRow`. |
| `src/components/vote/` | `CandidateOption.tsx` (`BallotSheet`, `CandidateOption`, `ChosenOption`: buletinul ca pe hârtie), `Stamp` (ștampila „VOTAT”), `BallotReview`, `CipherPreview` („Ce primește serverul”), `VoteSuccess` („Ai votat!”), `VerifiedSteps`, `Ticket` (chitanța), `BenalohAudit`. |
| `src/lib/` | `profile.tsx` (profilul, `registerWithProfile`), `lock.tsx` (blocarea, `expo-local-authentication`), `session.tsx` (credential, înregistrare, chitanță, verificarea finală, separat pe server), `storage.ts` (SecureStore), `keys.ts` (toate cheile din SecureStore), `wipe.ts` („Șterge profilul”, pe toate serverele), `vault.ts` (seiful cheilor de vot, în Android Keystore), `secure-screen.ts` (FLAG_SECURE), `final-checks.tsx` („Votul tău a fost numărat”), `send-ballot.ts` (trimiterea cu „Reîncearcă”), `update-gate.tsx` („Actualizează aplicația”), `local-server.ts` (datele serverului integrat, `expo-file-system`), `election-view.ts`, `errors.ts`, `pending-identity.ts`, `polyfills.ts`, `crash.tsx` (ecranul de eroare), `native.ts`, `notifications.ts`, `theme.tsx` (paletele de zi și de noapte, `makeStyles`, `useTheme`, fontul), `format.ts`, `useAsync.ts`, `useNow.ts`. |
| `src/api/` | Serverul ales (`config.ts`: setarea din aplicație, `EXPO_PUBLIC_API_URL` sau cel integrat; adresa verificată; `/health`) și clientul (`index.ts`). |
| `index.ts` | Intrarea aplicației: întâi `src/lib/polyfills.ts` (crypto pentru Hermes, ecranul de eroare), apoi Expo Router. |
| `test/` | `components.test.tsx` (16, și înscrierea la „doar NFC” cu provocarea serverului), `accessibility.test.tsx` (5: textul mărit, TalkBack, ajutorul pentru cip), `crash.test.tsx` (3: ecranul de eroare), `vault.test.ts` (4: seiful cheilor, FLAG_SECURE), `wipe.test.ts`, `final-checks.test.tsx`, `send-ballot.test.ts`, `update.test.tsx`, `privacy.test.tsx` (câte 1): 33 de teste (jest-expo). |
| `modules/evoting-nfc/` | Kotlin + JMRTD: PACE cu CAN, citirea DG1 și SOD, apoi protecția anti-copiere: Active Authentication (DG15, semnătura cipului, verificată pe server) și Chip Authentication (DG14, cheile noi verificate printr-o citire). |
| `modules/evoting-ocr/` | Kotlin + ML Kit: textul din fotografia MRZ-ului. |

Fluxul alegătorului, pas cu pas: [docs/DOCUMENTATIE.md §4](../../docs/DOCUMENTATIE.md#4-un-scrutin-complet-pas-cu-pas).
