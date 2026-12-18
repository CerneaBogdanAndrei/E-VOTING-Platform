// „Confidențialitate” în aplicație: toate secțiunile, același text ca pe site (PRIVACY_SECTIONS, din @evoting/api).

import { describe, expect, it } from '@jest/globals'
import { render, screen } from '@testing-library/react-native'
import { SafeAreaProvider } from 'react-native-safe-area-context'
import { PRIVACY_SECTIONS } from '../src/api'
import PrivacyScreen from '../src/app/confidentialitate'

const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }

describe('confidențialitatea', () => {
  it('toate secțiunile, cu pseudonimul și ștergerea', async () => {
    await render(
      <SafeAreaProvider initialMetrics={metrics}>
        <PrivacyScreen />
      </SafeAreaProvider>,
    )
    for (const section of PRIVACY_SECTIONS) expect(screen.getByText(section.title)).toBeTruthy()
    expect(screen.getByText(/HMAC\(k, scrutin ‖ CNP\)/)).toBeTruthy()
    expect(screen.getByText(/„Șterge profilul” \(în Profil\)/)).toBeTruthy()
  })
})
