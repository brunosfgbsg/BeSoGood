/**
 * Defeito do iOS (webkit.org/b/313800): na app instalada, ao voltar de outra app ou da página do Google, o ecrã
 * passa a ser medido com menos 82 pontos no iPhone Duo (a altura da faixa da hora), e tudo o que está preso ao
 * fundo sobe. Uma página com a altura do ecrã inteiro (100lvh, em styles.css, com data-app) faz o iOS voltar à
 * medida certa. Se ainda assim não voltar, mexer por instantes na etiqueta viewport obriga-o a medir outra vez.
 */
const SETTLE = 1000

export function keepFullHeight() {
  const installed = (navigator as { standalone?: boolean }).standalone === true
  if (!installed) return
  document.documentElement.dataset.app = ''
  const full = document.createElement('div')
  full.style.cssText = 'position:absolute;visibility:hidden;pointer-events:none;top:0;left:0;width:0;height:100lvh'
  document.body.append(full)

  const measureAgain = () => {
    const viewport = document.querySelector<HTMLMetaElement>('meta[name=viewport]')
    // Com uma janela aberta pode haver teclado, e aí a altura menor é normal.
    if (!viewport || document.hidden || document.querySelector('dialog[open]') || full.offsetHeight - innerHeight <= 1) return
    const original = viewport.content
    viewport.content = original.replace(/,\s*viewport-fit=cover/, '')
    requestAnimationFrame(() => requestAnimationFrame(() => { viewport.content = original }))
  }
  // Uma tentativa por cada momento em que o defeito aparece. Não se ouve o «resize», que a própria tentativa provoca.
  let timer = 0
  const later = () => { clearTimeout(timer); timer = window.setTimeout(measureAgain, SETTLE) }
  addEventListener('pageshow', later)
  document.addEventListener('visibilitychange', later)
  screen.orientation?.addEventListener('change', later)
  later()
}
