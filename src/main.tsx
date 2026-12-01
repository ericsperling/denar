import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import { App } from './App'

// Browser bitten, die Daten dauerhaft zu behalten (nicht bei Speicherknappheit löschen).
// Als Home-Bildschirm-App auf dem iPhone ist das ohnehin der Fall.
navigator.storage?.persist?.().catch(() => {})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
