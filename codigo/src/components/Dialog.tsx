import { useEffect, useRef } from 'react'

interface Props {
  title: string
  onClose: () => void
  /** Ao tocar fora da janela. */
  onOutside?: () => void
  /** Sem cabeçalho: a janela traz o seu. */
  compact?: boolean
  /** Não põe o cursor no primeiro campo ao abrir. */
  calm?: boolean
  className?: string
  children: React.ReactNode
}

export function Dialog({ title, onClose, onOutside, compact, calm, className, children }: Props) {
  const ref = useRef<HTMLDialogElement>(null)
  const startedOutside = useRef(false)
  const isOutside = (e: React.MouseEvent) => {
    const box = ref.current!.getBoundingClientRect()
    return e.target === ref.current &&
      (e.clientX < box.left || e.clientX > box.right || e.clientY < box.top || e.clientY > box.bottom)
  }
  useEffect(() => {
    const dialog = ref.current!
    if (!dialog.open) dialog.showModal()
    if (calm) dialog.focus()
    return () => dialog.close()
  }, [])
  return (
    <dialog
      ref={ref}
      aria-label={title}
      tabIndex={-1}
      className={className ?? (compact ? 'compact' : undefined)}
      onPointerDown={(e) => {
        startedOutside.current = isOutside(e)
      }}
      onClick={(e) => {
        if (startedOutside.current && isOutside(e)) onOutside?.()
      }}
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
    >
      {!compact && (
        <div className="sheet-head">
          <h2>{title}</h2>
          <button type="button" className="text" onClick={onClose}>Fechar</button>
        </div>
      )}
      {children}
    </dialog>
  )
}
