import '@fontsource/barlow/400.css'
import '@fontsource/barlow/500.css'
import '@fontsource/barlow/600.css'
import '@fontsource/barlow-condensed/500.css'
import '@fontsource/barlow-condensed/600.css'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import { lockUselessScroll } from './lib/scrollLock'
import { watchSideBar } from './lib/sideBar'
import { startTheme } from './lib/theme'
import './styles.css'

startTheme()

watchSideBar()
lockUselessScroll()
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
