/**
 * O iPhone Duo põe a hora, a bateria e a câmara numa coluna ao lado, e não em cima.
 * Quando um dos lados tem uma área reservada muito mais funda do que o outro, marca-o
 * em <html data-side="right|left">, e o CSS passa os separadores para essa coluna.
 * Num iPhone normal deitado, os dois lados são iguais e nada muda.
 */
const MIN_DIFFERENCE = 60

export function watchSideBar() {
  const probe = (side: string) => {
    const element = document.createElement('div')
    element.style.cssText = `position:fixed;visibility:hidden;pointer-events:none;top:0;left:0;height:1px;width:env(safe-area-inset-${side})`
    document.body.append(element)
    return element
  }
  const left = probe('left')
  const right = probe('right')
  const update = () => {
    const difference = right.offsetWidth - left.offsetWidth
    if (Math.abs(difference) < MIN_DIFFERENCE) delete document.documentElement.dataset.side
    else document.documentElement.dataset.side = difference > 0 ? 'right' : 'left'
  }
  update()
  // Dobrar, desdobrar ou rodar muda as áreas reservadas, e com elas a largura destes elementos.
  const observer = new ResizeObserver(update)
  observer.observe(left)
  observer.observe(right)
}
