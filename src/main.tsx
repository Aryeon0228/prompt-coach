import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import { StoreProvider } from './store'
import './styles.css'
import './question-layout.css'
import './prompt-output.css'
import './revision-layout.css'
import './history-layout.css'
import './settings-layout.css'
import './interface-guidelines.css'
import './first-session.css'
import './typography.css'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <StoreProvider>
      <App />
    </StoreProvider>
  </StrictMode>,
)
