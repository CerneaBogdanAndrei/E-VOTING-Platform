# @evoting/mobile

Aplicația alegătorului, gata de folosit singură: un profil din buletin (citit o dată, prin NFC de pe cip, cu camera sau de mână; fără cont și parolă), blocarea cu amprentă, față sau PIN, înscrierea la fiecare scrutin dintr-o atingere, vot criptat pe telefon, provocarea Benaloh, verificarea votului în registrul public și „Voturile mele” cu chitanțele. Pornește cu serverul integrat (același backend, cu datele pe telefon); serverul instituției se alege din Profil → Server. Expo SDK 57 + React Native 0.86 + Expo Router, cu două module native Kotlin.

```bash
cd apps/mobile && npm install          # instalare separată de restul monorepo-ului (vezi package.json)
npm run dev                            # Expo Go pe telefon, prin Wi-Fi (expo start --lan): vezi mai jos
npx expo start                         # Expo Go sau web (fără cip și OCR)
npx expo run:android                   # development build cu NFC, OCR și amprentă (cere Android SDK)
npx tsc --noEmit                       # verificarea tipurilor
npm test                               # 23 de teste (jest-expo, React Native Testing Library), pe serverul integrat
python scripts/iconite.py              # redesenează iconițele din assets/ (Python cu Pillow)
```

`EXPO_PUBLIC_API_URL` (sau `api_url` la construirea APK-ului) dă doar serverul implicit; pe telefon, IP-ul calculatorului din rețea (`http://192.168.1.20:3000`), nu `localhost`. Fără HTTPS se acceptă doar adrese din rețeaua locală. APK-ul se construiește pe GitHub (`.github/workflows/android-apk.yml`).

## Pe telefon, fără APK (Expo Go)

1. Pe telefon instalezi **Expo Go** din Magazin Play (o singură dată).
2. Pe calculator: `cd apps/mobile && npm run dev`. Telefonul și calculatorul trebuie să fie în aceeași rețea Wi-Fi. La prima pornire, Windows întreabă dacă Node poate primi conexiuni: alegi „Allow”.
3. În Expo Go, scanezi codul QR din terminal. Aplicația se încarcă în câteva secunde; orice modificare a codului apare singură pe telefon (sau scuturi telefonul → „Reload”).

În Expo Go merg ecranele, tema, fontul, votul, verificarea și blocarea; nu merg cipul (NFC) și OCR-ul (module native proprii), deci profilul se face de mână. Iconița aplicației se vede doar în APK, construit la cerere: Actions → Android APK → Run workflow.

## Structura

| Folder / fișier | Ce conține |
| --- | --- |
| `assets/`, `scripts/iconite.py` | Iconița (urna cu buletinul bifat), iconița adaptivă Android, logo-ul din aplicație, favicon-ul; scriptul care le desenează; `fonts/` (Atkinson Hyperlegible Next și Mono, licența OFL). |
| `app.json`, `metro.config.js`, `plugins/` | Configurarea Expo (și deblocarea cu amprentă/față), Metro (urmărește și `packages/`), pluginurile Android: împachetarea și HTTP în rețeaua locală. |
| `src/app/` | Ecranele (Expo Router): `index.tsx` (pornirea), `bun-venit.tsx`, `profil-nou/` (cum citim buletinul, `nfc`, `ajutor-nfc`, `scanare`, `manual`, `confirma`, `securitate`), `(tabs)/` (`scrutine`, `voturi`, `profil`), `scrutin/[id]/` (`index` cu înscrierea automată, `vot` cu verificarea alegerii, `confirmare` cu verificarea automată, `verifica`), `setari/server.tsx`, `despre.tsx`, `masuratori.tsx`, `_layout.tsx`. |
| `src/components/ui/` | `Screen` (cu butoanele fixate jos), `Card`, `Button`, `Tag`, `Notice`, `Field`, `Typography` (`Display`, `H1`, `H2`, `P`), `Text`/`TextInput` (fontul), `CheckMark`, `Segmented`, `Loading`, `Icon`, `Layout.tsx` (`Section`, `Row`, `SwitchRow`, `Details`, `Footer`, `Step`, `Chevron`), `Motion.tsx` (`FadeIn`, `usePressScale`, `Meter`, `PulseDot`, `useReducedMotion`). |
| `src/components/election/` | `ElectionCard` și `VoteNowCard`, `ProgressSteps`, `PrimaryAction` (`actionPlan`), `CandidateList`, `ResultCard`, `Turnout`, `Reminders`. |
| `src/components/identity/` | `IdentityCard`, `MrzSummary`, `KeyValueRow`. |
| `src/components/vote/` | `CandidateOption.tsx` (`BallotSheet`, `CandidateOption`, `ChosenOption`: buletinul ca pe hârtie), `Stamp` (ștampila „VOTAT”), `BallotReview`, `CipherPreview` („Ce primește serverul”), `VoteSuccess` („Ai votat!”), `VerifiedSteps`, `Ticket` (chitanța), `BenalohAudit`. |
| `src/lib/` | `profile.tsx` (profilul, `registerWithProfile`), `lock.tsx` (blocarea, `expo-local-authentication`), `session.tsx` (credential, înregistrare, chitanță, separat pe server), `storage.ts` (SecureStore), `local-server.ts` (datele serverului integrat, `expo-file-system`), `election-view.ts`, `errors.ts`, `pending-identity.ts`, `polyfills.ts`, `crash.tsx` (ecranul de eroare), `native.ts`, `notifications.ts`, `theme.tsx` (paletele de zi și de noapte, `makeStyles`, `useTheme`, fontul), `format.ts`, `useAsync.ts`, `useNow.ts`. |
| `src/api/` | Serverul ales (`config.ts`: setarea din aplicație, `EXPO_PUBLIC_API_URL` sau cel integrat; adresa verificată; `/health`) și clientul (`index.ts`). |
| `index.ts` | Intrarea aplicației: întâi `src/lib/polyfills.ts` (crypto pentru Hermes, ecranul de eroare), apoi Expo Router. |
| `test/` | `components.test.tsx` (15), `accessibility.test.tsx` (5: textul mărit, TalkBack, ajutorul pentru cip) și `crash.test.tsx` (3: ecranul de eroare): 23 de teste (jest-expo). |
| `modules/evoting-nfc/` | Kotlin + JMRTD: PACE cu CAN, citirea DG1 și SOD. |
| `modules/evoting-ocr/` | Kotlin + ML Kit: textul din fotografia MRZ-ului. |

Fluxul alegătorului, pas cu pas: [docs/DOCUMENTATIE.md §4](../../docs/DOCUMENTATIE.md#4-un-scrutin-complet-pas-cu-pas).
