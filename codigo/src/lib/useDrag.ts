import { useEffect, useRef, useState } from 'react'
import type { Task } from './tasks'

interface Press { task: Task; part: number; x: number; y: number; timer?: ReturnType<typeof setTimeout> }
export interface Drag { task: Task; x: number; y: number; over: string | null }

const HOLD = 300

const zoneAt = (x: number, y: number) =>
  document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-drop]')?.dataset.drop ?? null

/** Sem um sítio à vista onde largar, não vale a pena arrastar. */
const hasZones = () =>
  [...document.querySelectorAll<HTMLElement>('[data-drop]')].some((zone) => zone.offsetParent)

/**
 * Arrastar tarefas para zonas com `data-drop`. Com o rato começa logo ao mover.
 * Se não houver nenhuma à vista, `onLift` mostra uma página que as tenha, até se largar.
 * Com o dedo é preciso segurar um pouco, para não atrapalhar o deslizar da página.
 */
export function useDrag(
  onDrop: (task: Task, part: number, zone: string) => void,
  onLift: (lifted: boolean, dropped: boolean) => void,
) {
  const [drag, setDrag] = useState<Drag | null>(null)
  const press = useRef<Press | null>(null)
  const active = useRef(false)
  const lifted = useRef(false)

  const stop = (dropped = false) => {
    if (lifted.current) onLift(false, dropped)
    lifted.current = false
    clearTimeout(press.current?.timer)
    press.current = null
    setDrag(null)
    // O clique que se segue a largar ainda conta como parte do arrastar.
    setTimeout(() => {
      active.current = false
    })
  }
  const begin = (x: number, y: number) => {
    if (!press.current) return
    active.current = true
    if (!hasZones()) {
      lifted.current = true
      onLift(true, false)
    }
    setDrag({ task: press.current.task, x, y, over: zoneAt(x, y) })
  }

  useEffect(() => {
    // O React regista o touchmove como passivo, e assim a página deslizava por baixo da tarefa.
    const hold = (e: TouchEvent) => active.current && e.preventDefault()
    const escape = (e: KeyboardEvent) => e.key === 'Escape' && press.current && stop()
    addEventListener('touchmove', hold, { passive: false })
    addEventListener('keydown', escape)
    return () => {
      clearTimeout(press.current?.timer)
      removeEventListener('touchmove', hold)
      removeEventListener('keydown', escape)
    }
  }, [])

  const handle = (task: Task, part: number) => ({
    onPointerDown: (e: React.PointerEvent) => {
      if (e.button !== 0 || !e.isPrimary) return
      const { clientX: x, clientY: y } = e
      press.current = { task, part, x, y }
      if (e.pointerType === 'mouse') e.currentTarget.setPointerCapture(e.pointerId)
      else press.current.timer = setTimeout(() => begin(x, y), HOLD)
    },
    onPointerMove: (e: React.PointerEvent) => {
      if (!press.current) return
      const { clientX: x, clientY: y } = e
      if (active.current) return setDrag({ task, x, y, over: zoneAt(x, y) })
      const distance = Math.hypot(x - press.current.x, y - press.current.y)
      if (e.pointerType === 'mouse') {
        if (distance > 5) begin(x, y)
      } else if (distance > 10) stop()
    },
    onPointerUp: (e: React.PointerEvent) => {
      if (!press.current) return
      const zone = active.current ? zoneAt(e.clientX, e.clientY) : null
      stop(!!zone)
      if (zone) onDrop(task, part, zone)
    },
    onPointerCancel: () => press.current && stop(),
    onClickCapture: (e: React.MouseEvent) => {
      if (!active.current) return
      e.preventDefault()
      e.stopPropagation()
    },
    onContextMenu: (e: React.MouseEvent) => active.current && e.preventDefault(),
  })

  /** Verdadeiro durante o arrastar, para a página não mudar de semana com o mesmo gesto. */
  const isDragging = () => active.current

  return { drag, handle, isDragging }
}

export type Dragging = ReturnType<typeof useDrag>
export type Handle = Dragging['handle']
