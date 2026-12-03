# @evoting/mobile

Aplicația alegătorului: înregistrare cu buletinul (OCR pe MRZ sau NFC pe CEI; la scrutinele „doar NFC”, numai NFC), vot criptat pe telefon, provocarea Benaloh, verificarea votului pe board. Expo SDK 57 + React Native 0.86 + Expo Router, cu două module native Kotlin.

```bash
cd apps/mobile && npm install          # instalare separată de restul monorepo-ului (vezi package.json)
npx expo start                         # Expo Go sau web; fără EXPO_PUBLIC_API_URL folosește backend-ul simulat
npx expo run:android                   # development build cu NFC și OCR (cere Android SDK)
npx tsc --noEmit                       # verificarea tipurilor
npm test                               # 7 teste (jest-expo, React Native Testing Library), pe backend-ul simulat
```

Pe telefon, `EXPO_PUBLIC_API_URL` trebuie să fie IP-ul calculatorului din rețea (`http://192.168.1.20:3000`), nu `localhost`. APK-ul se construiește pe GitHub (`.github/workflows/android-apk.yml`).

## Structura

| Folder / fișier | Ce conține |
| --- | --- |
| `app.json`, `metro.config.js`, `plugins/` | Configurarea Expo, Metro (urmărește și `packages/`), pluginul de împachetare Android. |
| `src/app/` | Ecranele (Expo Router): `index.tsx` (lista scrutinelor), `masuratori.tsx` (măsurătorile pe telefon), `scrutin/[id]/` (`index`, `inregistrare`, `ocr`, `nfc`, `vot` (câte o alegere per scrutin, revotul, recuperarea chitanței), `confirmare`, `verifica` (și votul înlocuit)), `_layout.tsx`. |
| `src/components/ui/` | O componentă per fișier: `Screen`, `Card`, `Button`, `Tag`, `Notice`, `Field`, `Typography`, `ModeBanner`, `Loading`. |
| `src/components/election/` | `VoterSteps`, `PrimaryAction` (și „Votează din nou”, anularea), `CandidateList` și `ResultCard` (pe scrutine), `Reminders` („Amintește-mi să votez”), `IntervalNote`. |
| `src/components/identity/` | `MrzSummary`, `ModeTabs`, `KeyValueRow`. |
| `src/components/vote/` | `CandidateOption`, `BallotReview`, `BenalohAudit`. |
| `src/lib/` | `polyfills.ts`, `session.tsx` (credential, înregistrare, chitanță în SecureStore), `native.ts`, `notifications.ts` (amintirile locale, `expo-notifications`), `theme.ts`, `format.ts` și `useAsync.ts` (din `@evoting/api`). |
| `src/api/` | Alegerea clientului (real sau simulat). |
| `test/` | `components.test.tsx`: 7 teste ale componentelor (jest-expo). |
| `modules/evoting-nfc/` | Kotlin + JMRTD: PACE cu CAN, citirea DG1 și SOD. |
| `modules/evoting-ocr/` | Kotlin + ML Kit: textul din fotografia MRZ-ului. |

Fluxul alegătorului, pas cu pas: [docs/DOCUMENTATIE.md §4](../../docs/DOCUMENTATIE.md#4-un-scrutin-complet-pas-cu-pas).
