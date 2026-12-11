// Intrarea aplicației. Întâi completările pentru Hermes (crypto.getRandomValues) și ecranul de eroare, apoi
// Expo Router. Nu ajunge ca ele să fie primul import din `app/_layout.tsx`: Expo Router încarcă layout-urile în
// ordinea fișierelor, deci `(tabs)/_layout.tsx` (care aduce profilul și serverul integrat, cu cheile lui aleatoare)
// se încărca înaintea lui `_layout.tsx`, iar APK-ul se închidea la pornire cu „Property 'crypto' doesn't exist”.
import './src/lib/polyfills'
import 'expo-router/entry'
