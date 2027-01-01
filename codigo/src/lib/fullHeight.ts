/**
 * Defeito do iOS (webkit.org/b/313800): na app instalada, ao voltar de outra app ou da página do Google, o ecrã
 * passa a ser medido com menos espaço. No iPhone Duo perde a altura da faixa da hora (82 pontos) ou, com a hora
 * ao lado, a largura dessa coluna (84), e o que está preso às beiras fica afastado delas.
 *
 * Na altura, uma página do tamanho do ecrã inteiro (100lvh, em styles.css, com data-app) já ajuda. Quando não chega,
 * mexer por instantes na etiqueta viewport obriga o iOS a medir outra vez. A etiqueta volta sempre ao que era: com
 * medidas fixas, há relatos de a coluna do lado deixar de responder aos toques.
 *
 * O teclado também pode deixar o ecrã mais baixo depois de fechar. Enquanto se escreve, espera-se: aí a altura menor
 * é normal. A medida repete-se mais tarde, porque o defeito pode aparecer já depois da primeira.
 */
const SETTLE = 1000
const LATER = 2500
const MAX_TRIES = 2

export function keepFullHeight() {
  const installed = (navigator as { standalone?: boolean }).standalone === true
  const viewport = document.querySelector<HTMLMetaElement>('meta[name=viewport]')
  if (!installed || !viewport) return
  document.documentElement.dataset.app = ''
  const probe = (size: string) => {
    const element = document.createElement('div')
    element.style.cssText = `position:absolute;visibility:hidden;pointer-events:none;top:0;left:0;${size}`
    document.body.append(element)
    return element
  }
  const full = probe('width:0;height:100lvh')
  const column = probe('height:0;width:max(env(safe-area-inset-left), env(safe-area-inset-right))')

  const original = viewport.content
  const uncovered = original.replace(/,\s*viewport-fit=cover/, '')
  /** Falta exatamente a coluna da hora para a largura de um dos lados do ecrã? */
  const missingColumn = () => {
    const { offsetWidth } = column
    return offsetWidth >= 60 && [screen.width, screen.height].includes(innerWidth + offsetWidth)
  }

  const writing = () => document.activeElement?.matches('input, textarea, select') || 'keyboard' in document.documentElement.dataset

  let tries = 0
  let timer = 0
  let waiting = false
  let checkedLater = false
  const next = (delay: number) => { timer = window.setTimeout(measureAgain, delay) }
  const measureAgain = () => {
    if (document.hidden) return
    // Depois de se deixar de escrever, mais uma espera, para o teclado acabar de fechar.
    const wait = waiting
    waiting = writing()
    if (waiting || wait) return next(SETTLE)
    const narrow = missingColumn()
    if (!narrow && full.offsetHeight - innerHeight <= 1) {
      if (!checkedLater) next(LATER)
      checkedLater = true
      return
    }
    // Na largura, primeiro com as medidas certas, que não mexe nas áreas reservadas; se não chegar, como na altura.
    const sized = `width=${innerWidth + column.offsetWidth}, height=${full.offsetHeight}, initial-scale=1, viewport-fit=cover`
    viewport.content = narrow && tries === 0 ? sized : uncovered
    tries++
    requestAnimationFrame(() => requestAnimationFrame(() => { viewport.content = original }))
    if (tries < MAX_TRIES) next(SETTLE)
  }
  // Poucas tentativas por cada momento em que o defeito aparece, para nunca ficar a piscar.
  const start = () => {
    clearTimeout(timer)
    tries = 0
    waiting = checkedLater = false
    next(SETTLE)
  }
  addEventListener('pageshow', start)
  document.addEventListener('visibilitychange', start)
  screen.orientation?.addEventListener('change', start)
  // Uma janela que fecha com o cursor num campo nem sempre dá «focusout»: a espera começa logo ao entrar nele.
  document.addEventListener('focusin', () => { if (writing()) start() })
  document.addEventListener('focusout', start)
  // As tentativas também provocam «resize»: só conta quando muda o ecrã, ao dobrar ou desdobrar.
  const size = () => `${screen.width}x${screen.height}`
  let before = size()
  addEventListener('resize', () => {
    if (before === size()) return
    before = size()
    start()
  })
  start()
}
