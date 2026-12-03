import { Redirect, Tabs } from 'expo-router'
import type { ColorValue } from 'react-native'
import { Icon } from '../../components/ui'
import { useProfile } from '../../lib/profile'
import { colors } from '../../lib/theme'

const ballotIcon = ({ color }: { color: ColorValue }) => <Icon name="ballot" color={color} />
const receiptIcon = ({ color }: { color: ColorValue }) => <Icon name="receipt" color={color} />
const personIcon = ({ color }: { color: ColorValue }) => <Icon name="person" color={color} />

/** Cele trei file: scrutinele, voturile alegătorului (chitanțele) și profilul cu setările. */
export default function TabsLayout() {
  const { identity, loaded } = useProfile()
  // deschisă dintr-o notificare, fără profil: întâi crearea profilului
  if (loaded && !identity) return <Redirect href="/bun-venit" />
  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: colors.accent,
        tabBarInactiveTintColor: colors.muted,
        tabBarLabelStyle: { fontSize: 12, fontWeight: '600' },
        tabBarStyle: { backgroundColor: colors.surface, borderTopColor: colors.line },
        headerStyle: { backgroundColor: colors.surface },
        headerTintColor: colors.ink,
        headerTitleStyle: { fontWeight: '700' },
        headerShadowVisible: false,
        sceneStyle: { backgroundColor: colors.bg },
      }}
    >
      <Tabs.Screen name="scrutine" options={{ title: 'Scrutine', tabBarIcon: ballotIcon }} />
      <Tabs.Screen name="voturi" options={{ title: 'Voturile mele', tabBarIcon: receiptIcon }} />
      <Tabs.Screen name="profil" options={{ title: 'Profil', tabBarIcon: personIcon }} />
    </Tabs>
  )
}
