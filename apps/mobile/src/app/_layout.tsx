import '../lib/polyfills'
import { DarkTheme, DefaultTheme, router, Stack, ThemeProvider as NavigationTheme, type Theme } from 'expo-router'
import { useFonts } from 'expo-font'
import { useEffect, useMemo } from 'react'
import { View } from 'react-native'
import { StatusBar } from 'expo-status-bar'
import { CrashScreen } from '../lib/crash'
import { LockGate } from '../lib/lock'
import { onReminderOpened } from '../lib/notifications'
import { ProfileProvider } from '../lib/profile'
import { SessionProvider } from '../lib/session'
import { FinalChecksProvider } from '../lib/final-checks'
import { UpdateGate } from '../lib/update-gate'
import { fontFiles, ThemeProvider, useTheme } from '../lib/theme'

export default function RootLayout() {
  // fontul aplicației se încarcă din fișierele ei (câteva milisecunde); până atunci, doar fundalul
  const [fontsLoaded, fontError] = useFonts(fontFiles)
  return (
    <CrashScreen>
      <ThemeProvider>{fontsLoaded || fontError ? <App /> : <Blank />}</ThemeProvider>
    </CrashScreen>
  )
}

function Blank() {
  const { colors } = useTheme()
  return <View style={{ flex: 1, backgroundColor: colors.bg }} />
}

function App() {
  const { colors, scheme } = useTheme()
  // o amintire atinsă deschide scrutinul ei
  useEffect(() => onReminderOpened((id) => router.push({ pathname: '/scrutin/[id]', params: { id } })), [])
  // navigarea (fundalul dintre ecrane, antetele, bara de jos) în culorile și fontul paletei curente
  const navigation = useMemo<Theme>(() => {
    const base = scheme === 'dark' ? DarkTheme : DefaultTheme
    return {
      ...base,
      dark: scheme === 'dark',
      colors: {
        ...base.colors,
        primary: colors.accent,
        background: colors.bg,
        card: colors.bg,
        text: colors.ink,
        border: colors.line,
        notification: colors.bad,
      },
      fonts: {
        regular: { fontFamily: 'Atkinson-Regular', fontWeight: 'normal' },
        medium: { fontFamily: 'Atkinson-Medium', fontWeight: 'normal' },
        bold: { fontFamily: 'Atkinson-Bold', fontWeight: 'normal' },
        heavy: { fontFamily: 'Atkinson-ExtraBold', fontWeight: 'normal' },
      },
    }
  }, [colors, scheme])
  return (
    <NavigationTheme value={navigation}>
      <ProfileProvider>
        <SessionProvider>
          <FinalChecksProvider>
            <UpdateGate>
              <LockGate>
                <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
                <Stack
                  screenOptions={{
                    headerStyle: { backgroundColor: colors.bg },
                    headerTintColor: colors.ink,
                    headerTitleStyle: { fontFamily: 'Atkinson-Bold', fontSize: 18 },
                    headerShadowVisible: false,
                    headerBackTitle: 'Înapoi',
                    contentStyle: { backgroundColor: colors.bg },
                  }}
                >
                  <Stack.Screen name="index" options={{ headerShown: false }} />
                  <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
                  <Stack.Screen name="bun-venit" options={{ headerShown: false }} />
                  <Stack.Screen name="profil-nou/index" options={{ title: 'Profilul tău' }} />
                  <Stack.Screen name="profil-nou/nfc" options={{ title: 'Cartea electronică' }} />
                  <Stack.Screen name="profil-nou/ajutor-nfc" options={{ title: 'Cum citești cipul' }} />
                  <Stack.Screen name="profil-nou/scanare" options={{ title: 'Scanează buletinul' }} />
                  <Stack.Screen name="profil-nou/manual" options={{ title: 'Datele de pe buletin' }} />
                  <Stack.Screen name="profil-nou/confirma" options={{ title: 'Verifică datele' }} />
                  <Stack.Screen name="profil-nou/securitate" options={{ title: 'Protejează aplicația', headerBackVisible: false, gestureEnabled: false }} />
                  <Stack.Screen name="scrutin/[id]/index" options={{ title: 'Scrutin' }} />
                  <Stack.Screen name="scrutin/[id]/cip" options={{ title: 'Confirmă cu cipul' }} />
                  <Stack.Screen name="scrutin/[id]/vot" options={{ title: 'Votează' }} />
                  <Stack.Screen name="scrutin/[id]/confirmare" options={{ title: 'Vot trimis', headerBackVisible: false, gestureEnabled: false }} />
                  <Stack.Screen name="scrutin/[id]/verifica" options={{ title: 'Verifică votul' }} />
                  <Stack.Screen name="setari/server" options={{ title: 'Server' }} />
                  <Stack.Screen name="despre" options={{ title: 'Cum funcționează' }} />
                  <Stack.Screen name="confidentialitate" options={{ title: 'Confidențialitate' }} />
                  <Stack.Screen name="masuratori" options={{ title: 'Măsurători' }} />
                  <Stack.Screen name="licente" options={{ title: 'Licențe' }} />
                </Stack>
              </LockGate>
            </UpdateGate>
          </FinalChecksProvider>
        </SessionProvider>
      </ProfileProvider>
    </NavigationTheme>
  )
}
