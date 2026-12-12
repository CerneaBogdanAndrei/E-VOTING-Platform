// Ecranul de eroare. Într-un APK, o eroare neprinsă închide aplicația („… keeps stopping”), fără niciun mesaj.
// Aici, eroarea apare pe ecran, cu textul ei, iar alegătorul poate încerca din nou: la susținere, un mesaj e
// mai bun decât o aplicație care dispare, iar din captura de ecran se vede ce s-a stricat.
// Ecranul nu folosește tema, fontul sau alte componente ale aplicației: chiar ele ar putea fi cele stricate.

import { Component, type ReactNode } from 'react'
import { Pressable, ScrollView, Text, View } from 'react-native'

type Handler = (error: unknown, fatal?: boolean) => void
interface ErrorUtilsLike {
  getGlobalHandler(): Handler
  setGlobalHandler(handler: Handler): void
}

/** Ecranul montat, care primește erorile din afara randării; până la montare, eroarea așteaptă aici. */
let show: ((error: Error) => void) | null = null
let pending: Error | null = null

const asError = (e: unknown) => (e instanceof Error ? e : new Error(String(e)))

/**
 * Erorile fatale din afara randării (un temporizator, o animație, un apel nativ) ajung pe ecranul de eroare în loc
 * să închidă aplicația. În dezvoltare rămâne ecranul roșu al React Native, cu tot cu locul din cod.
 */
export function installCrashHandler(dev: boolean = __DEV__) {
  const utils = (globalThis as { ErrorUtils?: ErrorUtilsLike }).ErrorUtils
  if (!utils || dev) return
  const previous = utils.getGlobalHandler()
  utils.setGlobalHandler((error, fatal) => {
    if (!fatal) return previous(error, fatal)
    const e = asError(error)
    if (show) show(e)
    else pending = e
  })
}

/** Primele rânduri din stivă: destul ca să se vadă unde s-a stricat, fără să umple ecranul. */
const stackOf = (e: Error) => (e.stack ?? '').split('\n').slice(0, 12).join('\n')

export class CrashScreen extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: pending }

  static getDerivedStateFromError(error: unknown) {
    return { error: asError(error) }
  }

  /** Erorile fatale de după montare (handler-ul global) ajung aici. */
  private readonly receive = (error: Error) => this.setState({ error })

  componentDidMount() {
    show = this.receive
    pending = null
  }

  componentWillUnmount() {
    show = null
  }

  render() {
    const { error } = this.state
    if (!error) return this.props.children
    return (
      <View style={{ flex: 1, backgroundColor: '#ffffff', paddingTop: 64, paddingHorizontal: 22 }} accessibilityRole="alert">
        <Text style={{ fontSize: 24, fontWeight: '700', color: '#1b1f2a', marginBottom: 10 }}>Ceva nu a mers</Text>
        <Text style={{ fontSize: 16, lineHeight: 23, color: '#3b4253', marginBottom: 16 }}>
          Aplicația a întâlnit o eroare și s-a oprit aici, ca să nu se închidă. Fă o captură de ecran și trimite-o celui care se ocupă de aplicație, apoi
          încearcă din nou.
        </Text>
        <ScrollView style={{ flexGrow: 0, maxHeight: 320, backgroundColor: '#f1f2f5', borderRadius: 12, padding: 12, marginBottom: 18 }}>
          <Text selectable style={{ fontSize: 15, fontWeight: '700', color: '#b3261e', marginBottom: 8 }}>
            {error.name}: {error.message}
          </Text>
          <Text selectable style={{ fontSize: 12, lineHeight: 17, color: '#3b4253', fontFamily: 'monospace' }}>
            {stackOf(error)}
          </Text>
        </ScrollView>
        <Pressable
          onPress={() => this.setState({ error: null })}
          accessibilityRole="button"
          style={({ pressed }) => ({ backgroundColor: '#2b59e8', borderRadius: 14, paddingVertical: 15, alignItems: 'center', opacity: pressed ? 0.8 : 1 })}
        >
          <Text style={{ color: '#ffffff', fontSize: 17, fontWeight: '700' }}>Încearcă din nou</Text>
        </Pressable>
      </View>
    )
  }
}
