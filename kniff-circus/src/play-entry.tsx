import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import PlayPage from './play/PlayPage'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <PlayPage />
  </StrictMode>
)
