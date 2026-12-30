const scrolls = (element: Element) =>
  /auto|scroll/.test(getComputedStyle(element).overflowY) && element.scrollHeight - element.clientHeight > 1

/** O gesto começou em alguma coisa que tem mesmo por onde deslizar? */
function canScroll(target: Element, x: number, y: number): boolean {
  const dialog = document.querySelector('dialog[open]')
  if (dialog) {
    // O fundo escurecido conta como parte da janela, mas não a deve deslizar.
    const box = dialog.getBoundingClientRect()
    if (x < box.left || x > box.right || y < box.top || y > box.bottom) return false
  }
  for (let element: Element | null = target; element && element !== document.body; element = element.parentElement) {
    if (scrolls(element)) return true
    if (element === dialog) return false
  }
  const root = document.documentElement
  return !dialog && root.scrollHeight - innerHeight > 1
}

/**
 * No iPhone, uma página que cabe no ecrã ainda se estica com o dedo, e a que está por trás de
 * uma janela aberta desliza. Aqui trava-se o gesto quando não há nada para deslizar; onde há,
 * o CSS (overscroll-behavior) tira o efeito elástico nas pontas.
 */
export function lockUselessScroll() {
  let start: { x: number; y: number; allowed: boolean } | null = null
  addEventListener('touchstart', (e) => {
    const { clientX: x, clientY: y } = e.touches[0]
    start = e.touches.length === 1 && e.target instanceof Element ? { x, y, allowed: canScroll(e.target, x, y) } : null
  }, { passive: true })
  addEventListener('touchmove', (e) => {
    if (!start || start.allowed || !e.cancelable || e.touches.length > 1) return
    // Uma folga pequena, para um toque com o dedo a tremer continuar a ser um toque.
    if (Math.hypot(e.touches[0].clientX - start.x, e.touches[0].clientY - start.y) > 4) e.preventDefault()
  }, { passive: false })
}
