// Accesibilitatea: textul mărit din setările telefonului (până la dublu, cifrele din cercuri mai puțin),
// etichetele pentru cititorul de ecran (câmpurile, pașii, progresul) și ajutorul pentru citirea cipului,
// cu variantele lui (fără cip; votul la secție când scrutinul cere cipul).

import { beforeEach, describe, expect, it, jest } from '@jest/globals'
import { fireEvent, render, screen } from '@testing-library/react-native'
import type { ReactNode } from 'react'
import { SafeAreaProvider } from 'react-native-safe-area-context'
import type { Registration } from '../src/api'
import { ProgressSteps } from '../src/components/election/ProgressSteps'
import { Field, Meter, Step } from '../src/components/ui'
import { MAX_TEXT_SCALE, SMALL_TEXT_SCALE, Text } from '../src/components/ui/Text'
import NfcHelpScreen from '../src/app/profil-nou/ajutor-nfc'

const mockParams: { upgrade?: string } = {}
const mockRouter = { back: jest.fn(), push: jest.fn(), replace: jest.fn() }
// jest.mock urcă deasupra importurilor: routerul se citește abia când ecranul îl folosește
jest.mock('expo-router', () => ({
  useLocalSearchParams: () => mockParams,
  get router() {
    return mockRouter
  },
}))

const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }
const withSafeArea = ({ children }: { children: ReactNode }) => <SafeAreaProvider initialMetrics={metrics}>{children}</SafeAreaProvider>

/** De câte ori poate Android mări un text al aplicației (din setările telefonului). */
const scaleOf = (text: string) => screen.getByText(text).props.maxFontSizeMultiplier

describe('accesibilitatea', () => {
  beforeEach(() => {
    delete mockParams.upgrade
    jest.clearAllMocks()
  })

  it('textul mărit: până la de două ori peste tot; cifrele din cercurile pașilor, mai puțin', async () => {
    await render(<Text>Scrutine</Text>)
    expect(scaleOf('Scrutine')).toBe(MAX_TEXT_SCALE)
    expect(MAX_TEXT_SCALE).toBe(2)

    await render(<Step n={3} title="Verificarea" text="Votul e în registru." />)
    expect(scaleOf('3')).toBe(SMALL_TEXT_SCALE)
    // pasul se citește dintr-o bucată: numărul, titlul și explicația
    expect(screen.getByLabelText('Pasul 3: Verificarea. Votul e în registru.')).toBeTruthy()
  })

  it('câmpurile: eticheta e anunțată odată cu câmpul, explicația ca indiciu, eroarea ca alertă', async () => {
    await render(<Field label="CAN" hint="Cele 6 cifre de pe buletin." value="" onChangeText={() => {}} />)
    const input = screen.getByLabelText('CAN')
    expect(input.props.accessibilityHint).toBe('Cele 6 cifre de pe buletin.')

    await render(<Field label="CNP" error="CNP-ul nu e valid." value="123" onChangeText={() => {}} />)
    expect(screen.getByLabelText('CNP').props.accessibilityHint).toBe('CNP-ul nu e valid.')
    expect(screen.getByRole('alert')).toHaveTextContent('CNP-ul nu e valid.')
  })

  it('pașii alegătorului și bara de progres se citesc ca progres, cu ce e făcut', async () => {
    await render(<ProgressSteps session={{ registration: {} as Registration }} />)
    expect(screen.getByLabelText('Pasul 2 din 3: Vot. Făcut: înscriere')).toBeTruthy()

    await render(<Meter value={0.4} />)
    expect(screen.getByRole('progressbar').props.accessibilityValue).toEqual({ min: 0, max: 100, now: 40 })
  })

  it('ajutorul pentru cip: pașii, setările NFC, apoi camera sau datele de mână', async () => {
    await render(<NfcHelpScreen />, { wrapper: withSafeArea })
    expect(screen.getByLabelText(/^Pasul 1: Pornește NFC-ul/)).toBeTruthy()
    expect(screen.getByLabelText(/^Pasul 7: Ține-l nemișcat/)).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Deschide setările NFC' })).toBeTruthy()
    fireEvent.press(screen.getByRole('button', { name: 'Completează datele de mână' }))
    expect(mockRouter.replace).toHaveBeenCalledWith({ pathname: '/profil-nou/manual', params: mockParams })
  })

  it('ajutorul pentru cip, când scrutinul cere cipul: fără variantele optice, cu votul la secție', async () => {
    mockParams.upgrade = '1'
    await render(<NfcHelpScreen />, { wrapper: withSafeArea })
    expect(screen.getByText(/poți vota la secția de votare, pe hârtie/)).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Completează datele de mână' })).toBeNull()
    // butonul de jos (cu animația apăsării) e apăsat ultimul în fișier: animația pornită nu mai atinge alt test
    fireEvent.press(screen.getByRole('button', { name: 'Am înțeles, încerc din nou' }))
    expect(mockRouter.back).toHaveBeenCalled()
  })
})
