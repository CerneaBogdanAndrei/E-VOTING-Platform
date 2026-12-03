import '../lib/polyfills'
import { router, Stack } from 'expo-router'
import { useEffect } from 'react'
import { StatusBar } from 'expo-status-bar'
import { LockGate } from '../lib/lock'
import { onReminderOpened } from '../lib/notifications'
import { ProfileProvider } from '../lib/profile'
import { SessionProvider } from '../lib/session'
import { colors } from '../lib/theme'

export default function RootLayout() {
  // o amintire atinsă deschide scrutinul ei
  useEffect(() => onReminderOpened((id) => router.push({ pathname: '/scrutin/[id]', params: { id } })), [])
  return (
    <ProfileProvider>
      <SessionProvider>
        <LockGate>
          <StatusBar style="dark" />
          <Stack
            screenOptions={{
              headerStyle: { backgroundColor: colors.surface },
              headerTintColor: colors.ink,
              headerTitleStyle: { fontWeight: '600' },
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
            <Stack.Screen name="profil-nou/scanare" options={{ title: 'Scanează buletinul' }} />
            <Stack.Screen name="profil-nou/manual" options={{ title: 'Datele de pe buletin' }} />
            <Stack.Screen name="profil-nou/confirma" options={{ title: 'Verifică datele' }} />
            <Stack.Screen name="profil-nou/securitate" options={{ title: 'Protejează aplicația', headerBackVisible: false, gestureEnabled: false }} />
            <Stack.Screen name="scrutin/[id]/index" options={{ title: 'Scrutin' }} />
            <Stack.Screen name="scrutin/[id]/vot" options={{ title: 'Votează' }} />
            <Stack.Screen name="scrutin/[id]/confirmare" options={{ title: 'Vot trimis', headerBackVisible: false, gestureEnabled: false }} />
            <Stack.Screen name="scrutin/[id]/verifica" options={{ title: 'Verifică votul' }} />
            <Stack.Screen name="setari/server" options={{ title: 'Server' }} />
            <Stack.Screen name="despre" options={{ title: 'Cum funcționează' }} />
            <Stack.Screen name="masuratori" options={{ title: 'Măsurători' }} />
          </Stack>
        </LockGate>
      </SessionProvider>
    </ProfileProvider>
  )
}
