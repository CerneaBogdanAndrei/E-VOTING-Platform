// Pagina „Confidențialitate”, aceeași în aplicație și pe site: ce date se citesc, ce rămâne pe telefon, ce primește
// serverul, pseudonimul CNP, criptarea votului, cât timp se păstrează fiecare și cum se șterg. Textele descriu exact
// ce face codul (trimiterile din paranteze sunt pentru cine vrea să verifice).

export interface PrivacySection {
  title: string
  paragraphs: string[]
}

export const PRIVACY_SECTIONS: PrivacySection[] = [
  {
    title: 'Ce citește aplicația din buletin',
    paragraphs: [
      'Numele, CNP-ul, numărul documentului și datele de naștere și de expirare, din zona MRZ de pe spatele buletinului: cu camera (textul se recunoaște pe telefon, cu ML Kit, iar imaginea nu se păstrează și nu se trimite nicăieri) sau de pe cipul cărții electronice, prin NFC.',
      'De pe cip se citesc doar DG1 (aceleași date ca MRZ-ul), SOD (semnătura statului peste ele) și, dacă există, DG14 și DG15 (cheile publice cu care cipul își dovedește originalitatea). Poza (DG2) nu se citește. Cipul se deschide doar cu CAN-ul, cele 6 cifre de pe fața buletinului.',
    ],
  },
  {
    title: 'Ce rămâne pe telefon',
    paragraphs: [
      'Profilul (datele din buletin, datele de pe cip și CAN-ul), cheia de vot a fiecărui scrutin, înscrierea și chitanța (codul de urmărire). Toate stau criptate în SecureStore, cu o cheie din Android Keystore, separat pentru fiecare server.',
      'Cheia secretă de vot se face pe telefon, câte una la fiecare scrutin, și nu pleacă niciodată de pe el. Cu blocarea aplicației pornită, ea e sigilată în plus cu o cheie din Android Keystore care se poate folosi doar la scurt timp după deblocarea telefonului (amprentă sau PIN).',
      'Opțiunea aleasă nu se păstrează nicăieri: după trimitere, rămâne doar codul de urmărire. Ecranele cu CNP-ul, votul și chitanța nu apar în capturi de ecran și nici în lista aplicațiilor recente.',
    ],
  },
  {
    title: 'Ce primește serverul',
    paragraphs: [
      'La înscriere: CNP-ul (la scanarea cu camera) sau DG1 și SOD (cu cipul), ca serverul să verifice că ești pe lista alegătorilor și, la cip, semnătura statului. Plus cheia publică de vot a scrutinului. Serverul nu păstrează CNP-ul: din el calculează un pseudonim și păstrează doar pseudonimul și cheia publică.',
      'La vot: buletinul criptat, dovezile matematice că e valid și semnătura cu cheia de vot. Nimic din buletin nu spune cine ești: legătura cu persoana e doar pseudonimul de la înscriere.',
      'Aplicația nu trimite statistici, nu are reclame, nu cere locația, iar amintirile despre vot sunt notificări locale, programate pe telefon.',
    ],
  },
  {
    title: 'Pseudonimul CNP',
    paragraphs: [
      'Pseudonimul e HMAC(k, scrutin ‖ CNP): o amprentă HMAC-SHA256 a CNP-ului, calculată cu o cheie secretă k care stă doar în configurarea serverului, nu în baza de date, și cu ID-ul scrutinului. Fără k, din pseudonim nu se poate afla CNP-ul.',
      'Fiind diferit la fiecare scrutin, pseudonimul nu permite legarea aceleiași persoane de la un scrutin la altul, nici de cineva care vede toată baza de date.',
    ],
  },
  {
    title: 'Votul e criptat',
    paragraphs: [
      'Alegerea se criptează pe telefon (ElGamal pe ristretto255) cu cheia scrutinului, împărțită între mai mulți trustees independenți. Se decriptează doar totalul voturilor, adunate criptat, și doar cu participarea trustees; niciun vot individual nu se decriptează, iar serverul singur nu poate afla nimic.',
      'Cu codul de urmărire îți verifici votul în registrul public, iar după numărare aplicația verifică singură că a fost numărat. Registrul nu conține nimic despre persoană.',
    ],
  },
  {
    title: 'Cât timp se păstrează',
    paragraphs: [
      'Registrul public (buletinele criptate), rezultatul, dovezile și jurnalul de audit rămân, ca oricine să poată verifica scrutinul și după încheiere. Nu conțin CNP-uri, nume sau pseudonime.',
      'Lista alegătorilor (pseudonimele) și legătura dintre pseudonim și cheia de vot se șterg definitiv după perioada de contestații: implicit 72 de ore după publicarea rezultatului (sau după anulare), de comisie, cu confirmarea a doi membri. După ștergere, verificarea publică dă același rezultat.',
      'Pe telefon, datele rămân până le ștergi.',
    ],
  },
  {
    title: 'Cum ștergi datele',
    paragraphs: [
      '„Șterge profilul” (în Profil) șterge de pe telefon tot ce a păstrat aplicația, pentru toate serverele folosite: profilul cu CNP-ul, cheile de vot, chitanțele, datele serverului integrat, amintirile și setările. Voturile deja trimise rămân în registrul public, anonime, și se numără.',
      'Pe server, datele de identitate se șterg după perioada de contestații (mai sus); până atunci, ele sunt necesare ca o contestație să poată fi verificată.',
    ],
  },
]
