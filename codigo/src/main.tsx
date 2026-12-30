import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import { lockUselessScroll } from './lib/scrollLock'
import { watchSideBar } from './lib/sideBar'
import { startTheme } from './lib/theme'
import './styles.css'
import './native.css'

startTheme()

watchSideBar()
lockUselessScroll()
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
