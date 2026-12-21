import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { IntegralsPage } from './academic/IntegralsPage'
import './academic/site.css'

createRoot(document.getElementById('root')!).render(
  <StrictMode><IntegralsPage /></StrictMode>,
)
