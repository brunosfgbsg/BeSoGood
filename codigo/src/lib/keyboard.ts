/**
 * No iPhone e no iPad, o teclado abre por cima da página e não lhe muda o tamanho: uma janela centrada, ou encostada
 * ao fundo, fica por baixo dele. Só o visualViewport diz que parte se vê. Com o teclado aberto, marca-se
 * <html data-keyboard> e guardam-se as medidas dessa parte, e o CSS (styles.css) centra lá as janelas.
 */
/** Depois de fechar o teclado, o iOS 26 pode deixar 24 pontos a menos (webkit.org/b/297779): não conta como teclado. */
const MIN_KEYBOARD = 40

export function watchKeyboard() {
  const view = window.visualViewport
  if (!view) return
  const root = document.documentElement
  let last = ''

  /** O campo onde se escreve fica à vista dentro da janela, quando ela não cabe toda. */
  const reveal = () => {
    const field = document.activeElement
    const dialog = field?.closest('dialog')
    if (!field || !dialog || field === dialog) return
    const box = dialog.getBoundingClientRect()
    const { top, bottom } = field.getBoundingClientRect()
    const above = box.top + 8 - top
    const below = bottom - (box.bottom - 12)
    if (above > 0) dialog.scrollTop -= above
    else if (below > 0) dialog.scrollTop += Math.min(below, -above)
  }

  const update = () => {
    // Com a página ampliada, também se vê menos altura, sem haver teclado.
    const open = root.clientHeight - view.height * view.scale > MIN_KEYBOARD
    const now = open ? `${view.offsetTop} ${view.height}` : ''
    if (now === last) return
    last = now
    root.toggleAttribute('data-keyboard', open)
    if (open) {
      root.style.setProperty('--view-top', `${view.offsetTop}px`)
      root.style.setProperty('--view-height', `${view.height}px`)
      reveal()
    }
  }
  view.addEventListener('resize', update)
  view.addEventListener('scroll', update)
  // Ao passar de um campo para outro, o teclado já está aberto e as medidas podem não mudar.
  document.addEventListener('focusin', () => requestAnimationFrame(() => {
    update()
    if (last) reveal()
  }))
  update()
}
