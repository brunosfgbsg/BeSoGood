import { useEffect, useRef } from 'react'

interface Props {
  title: string
  onClose: () => void
  /** Fecha ao tocar fora. Só para janelas onde não se perde nada do que foi escrito. */
  closeOnOutside?: boolean
  children: React.ReactNode
}

export function Dialog({ title, onClose, closeOnOutside, children }: Props) {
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
    return () => dialog.close()
  }, [])
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onPointerDown={(e) => {
        startedOutside.current = isOutside(e)
      }}
      onClick={(e) => {
        if (closeOnOutside && startedOutside.current && isOutside(e)) onClose()
      }}
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
    >
      <div className="sheet-head">
        <h2>{title}</h2>
        <button type="button" className="text" onClick={onClose}>Fechar</button>
      </div>
      {children}
    </dialog>
  )
}
