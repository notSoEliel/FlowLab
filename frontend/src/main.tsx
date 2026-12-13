import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './styles.css'
import { App } from './App'
import './brand.css'

const root = document.getElementById('root')
if (!root) throw new Error('FlowLab root element is missing')

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
