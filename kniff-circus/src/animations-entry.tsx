import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { AnimationsPage } from './academic/AnimationsPage'
import './academic/site.css'

createRoot(document.getElementById('root')!).render(
  <StrictMode><AnimationsPage /></StrictMode>,
)
