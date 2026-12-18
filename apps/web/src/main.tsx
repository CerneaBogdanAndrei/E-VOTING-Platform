import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router'
import './styles/index.css'
import App from './App.tsx'
import { ErrorBoundary } from './components/layout/ErrorBoundary'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {/* la rădăcină: și o eroare în bara de sus sau în rutare arată mesajul, nu o pagină albă */}
    <ErrorBoundary>
      <BrowserRouter>
        <App />
      </BrowserRouter>
    </ErrorBoundary>
  </StrictMode>,
)
