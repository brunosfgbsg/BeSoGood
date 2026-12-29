export type ThemeChoice = 'auto' | 'light' | 'dark'

// index.html lê a mesma chave antes de desenhar a página, para não piscar em claro.
const KEY = 'besogood-tema'
const system = matchMedia('(prefers-color-scheme: dark)')

export function themeChoice(): ThemeChoice {
  try {
    const saved = localStorage.getItem(KEY)
    return saved === 'light' || saved === 'dark' ? saved : 'auto'
  } catch {
    return 'auto'
  }
}

function apply(choice: ThemeChoice) {
  const dark = choice === 'dark' || (choice === 'auto' && system.matches)
  document.documentElement.dataset.theme = dark ? 'dark' : 'light'
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#0d1f1c' : '#1f4a43')
}

export function chooseTheme(choice: ThemeChoice) {
  try {
    localStorage.setItem(KEY, choice)
  } catch {
    // Sem armazenamento, a escolha vale até fechar a app.
  }
  apply(choice)
}

/** Aplica a escolha guardada e acompanha o sistema quando está em «Automático». */
export function startTheme() {
  apply(themeChoice())
  system.addEventListener('change', () => apply(themeChoice()))
}
