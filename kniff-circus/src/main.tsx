import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { CourseworkPage } from './academic/CourseworkPage'
import { HomePage } from './academic/HomePage'
import './academic/site.css'

const root = document.getElementById('root')!

createRoot(root).render(
  <StrictMode>
    {root.dataset.page === 'coursework' ? <CourseworkPage /> : <HomePage />}
  </StrictMode>,
)
