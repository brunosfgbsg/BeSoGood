import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import { keepFullHeight } from './lib/fullHeight'
import { watchKeyboard } from './lib/keyboard'
import { calendarsAvailable, takeAnswer } from './lib/google'
import { lockUselessScroll } from './lib/scrollLock'
import { watchSideBar } from './lib/sideBar'
import { startTheme } from './lib/theme'
import './styles.css'
import './native.css'
import './calendar.css'
import './week.css'
import './search.css'
import './month.css'

// Antes de tudo: a autorização do Google não pode ficar no endereço da página.
const answer = calendarsAvailable ? takeAnswer() : null

startTheme()

watchSideBar()
keepFullHeight()
watchKeyboard()
lockUselessScroll()
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App answer={answer} />
  </StrictMode>,
)
