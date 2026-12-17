import { Component, type ErrorInfo, type ReactNode } from 'react'

/**
 * O eroare neașteptată la randare (un bug, date într-o formă neprevăzută) nu mai lasă pagina albă: apare „A apărut o
 * eroare neașteptată”, cu mesajul și „Reîncarcă”. Pus la rădăcină și în jurul conținutului fiecărei pagini, deci bara
 * de sus rămâne și se poate naviga în continuare. `resetKey` (adresa paginii): la navigare, eroarea veche dispare, fără
 * să se remonteze ce e sub boundary (de exemplu intrarea în panoul comisiei, verificată o singură dată).
 */
type Props = { children: ReactNode; resetKey?: string }
type State = { error: Error | null; resetKey?: string }

export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null, resetKey: this.props.resetKey }

  static getDerivedStateFromError(error: Error) {
    return { error }
  }

  // la altă adresă, eroarea paginii de dinainte dispare
  static getDerivedStateFromProps(props: Props, state: State): Partial<State> | null {
    return props.resetKey !== state.resetKey ? { error: null, resetKey: props.resetKey } : null
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    // în consolă rămâne tot, pentru depanare
    console.error('Eroare neașteptată în pagină', error, info.componentStack)
  }

  render() {
    if (!this.state.error) return this.props.children
    return (
      <div className="state" role="alert">
        <span className="state-title">A apărut o eroare neașteptată</span>
        <p>Pagina nu a putut fi afișată. Reîncarcă pagina; dacă eroarea se repetă, anunță comisia electorală.</p>
        <p className="hint mono">{this.state.error.message}</p>
        <button type="button" className="btn btn-primary" onClick={() => location.reload()}>
          Reîncarcă
        </button>
      </div>
    )
  }
}
