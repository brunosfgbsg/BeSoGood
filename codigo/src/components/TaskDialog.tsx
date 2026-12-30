import { useRef, useState } from 'react'
import { addDays, shortDate, today, weekdayShort, type Day } from '../lib/days'
import {
  durationLabel, endOf, endsAfterDeadline, HALF_NAMES, MAX_HALVES, PRIORITY_NAMES,
  type Draft, type Half, type PlacedTask, type Priority, type Slot, type Task,
} from '../lib/tasks'
import { Dialog } from './Dialog'
import { Calendar, Check, Close, Copy, Minus, Plus, Trash } from './icons'

interface Props {
  task: PlacedTask | null
  /** Uma tarefa nova que começa como cópia de outra. */
  copy: Draft | null
  start: Slot | null
  suggestedDay: Day
  onClose: () => void
  /** `done` só vem quando se conclui ou reabre a tarefa. */
  onSave: (draft: Draft, done?: boolean) => Promise<void>
  /** Guarda o que ficou escrito ao tocar fora da janela, com a possibilidade de anular. */
  onLeave: (draft: Draft) => Promise<void>
  onDelete: (task: Task) => void
  onDuplicate: (draft: Draft) => void
}

const fields = ({ title, notes, deadline, start, halves, priority }: Draft): Draft =>
  ({ title, notes, deadline, start: start && { day: start.day, half: start.half }, halves, priority: priority ?? 0 })

/** Aqui o espaço é curto: o ano só aparece quando faz falta para não haver dúvida. */
const chipDate = (day: Day) => {
  const now = today()
  return shortDate(day, day > addDays(now, -180) && day < addDays(now, 330) ? day : now)
}

interface DateChipProps {
  label: string
  value: Day | null
  text: string
  onChange: (day: Day) => void
  clearLabel: string
  onClear: () => void
}

/** Uma data numa pastilha: tocar abre o calendário do sistema, e o × tira-a. */
const DateChip = ({ label, value, text, onChange, clearLabel, onClear }: DateChipProps) => (
  <div className="chip">
    <label>
      <Calendar />
      <span>{text}</span>
      <input type="date" aria-label={label} value={value ?? ''}
        onClick={(e) => e.currentTarget.showPicker?.()}
        onChange={(e) => (e.target.value ? onChange(e.target.value) : onClear())} />
    </label>
    {value && <button type="button" aria-label={clearLabel} onClick={onClear}><Close /></button>}
  </div>
)

export function TaskDialog({
  task, copy, start: initial, suggestedDay, onClose, onSave, onLeave, onDelete, onDuplicate,
}: Props) {
  const from = task ?? copy
  const [title, setTitle] = useState(from?.title ?? '')
  const [notes, setNotes] = useState(from?.notes ?? '')
  const [deadline, setDeadline] = useState<Day | null>(from?.deadline ?? null)
  const [start, setStart] = useState<Slot | null>(initial)
  const [halves, setHalves] = useState(from?.halves ?? 1)
  const [priority, setPriority] = useState<Priority>(from?.priority ?? 0)
  const [saving, setSaving] = useState(false)
  const end = endOf({ start, halves })
  const late = endsAfterDeadline({ start, halves, deadline })

  const draft = fields({ title: title.trim(), notes: notes.trim(), deadline, start, halves, priority })

  const save = async (done?: boolean) => {
    if (!draft.title || saving) return
    setSaving(true)
    await onSave(draft, done)
    setSaving(false)
  }

  const titleInput = useRef<HTMLInputElement>(null)
  const leave = async () => {
    if (saving) return
    // Uma tarefa que já existe não fica sem título.
    const kept = { ...draft, title: draft.title || (task?.title ?? '') }
    if (!kept.title) {
      if (draft.notes) titleInput.current?.focus()
      else onClose()
      return
    }
    if (task && JSON.stringify(fields(task)) === JSON.stringify(kept)) {
      onClose()
      return
    }
    setSaving(true)
    await onLeave(kept)
    setSaving(false)
  }

  return (
    <Dialog compact calm={!!from} title={task ? 'Editar tarefa' : 'Nova tarefa'} onClose={onClose} onOutside={() => void leave()}>
      <form onSubmit={(e) => {
        e.preventDefault()
        void save()
      }}>
        <div className="line">
          <input ref={titleInput} className="task-title" aria-label="O que há para fazer" placeholder="O que há para fazer"
            value={title} onChange={(e) => setTitle(e.target.value)} autoFocus={!from} required enterKeyHint="done" autoComplete="off" />
          <button type="button" className="priority-button" data-level={priority}
            aria-label={`Prioridade: ${PRIORITY_NAMES[priority]}`} title={PRIORITY_NAMES[priority]}
            onClick={() => setPriority(((priority + 1) % 4) as Priority)}>{'!'.repeat(priority || 1)}</button>
          <button type="button" className="icon" aria-label="Fechar" onClick={onClose}><Close /></button>
        </div>

        <div className="line">
          <DateChip label="Dia em que a faço" value={start?.day ?? null}
            text={start ? `${weekdayShort(start.day)}, ${chipDate(start.day)}` : 'Por planear'}
            onChange={(day) => setStart({ day, half: start?.half ?? initial?.half ?? 0 })}
            clearLabel="Deixar por planear" onClear={() => setStart(null)} />
          {start ? (
            <div className="segments">
              {([0, 1] as Half[]).map((half) => (
                <label key={half}>
                  <input type="radio" name="half" checked={start.half === half} onChange={() => setStart({ ...start, half })} />
                  <span>{HALF_NAMES[half]}</span>
                </label>
              ))}
            </div>
          ) : (
            <button type="button" className="chip" onClick={() => setStart(initial ?? { day: suggestedDay, half: 0 })}>
              {weekdayShort(suggestedDay)}, {chipDate(suggestedDay)}
            </button>
          )}
        </div>

        <div className="line">
          <div className="chip stepper" role="group" aria-label="Duração">
            <button type="button" aria-label="Menos meio dia" disabled={halves === 1}
              onClick={() => setHalves(halves - 1)}><Minus /></button>
            <output>{durationLabel(halves)}</output>
            <button type="button" aria-label="Mais meio dia" disabled={halves === MAX_HALVES}
              onClick={() => setHalves(halves + 1)}><Plus /></button>
          </div>
          <DateChip label="Data limite" value={deadline} text={deadline ? `Até ${chipDate(deadline)}` : 'Sem limite'}
            onChange={setDeadline} clearLabel="Tirar a data limite" onClear={() => setDeadline(null)} />
        </div>

        {task?.carriedFrom && start === initial && (
          <p className="ends">
            Avançou de {weekdayShort(task.carriedFrom.day)}, {chipDate(task.carriedFrom.day)}, {HALF_NAMES[task.carriedFrom.half].toLowerCase()}.
          </p>
        )}
        {end && (halves > 1 || late) && (
          <p className="ends" data-late={late || undefined}>
            Acaba {weekdayShort(end.day)}, {chipDate(end.day)}, {end.half === 0 ? 'de manhã' : 'à tarde'}.
            {late && ' Passa da data limite.'}
          </p>
        )}

        <textarea aria-label="Notas" placeholder="Notas" rows={1} value={notes} onChange={(e) => setNotes(e.target.value)} />

        <div className="line actions">
          {task && (
            <>
              <button type="button" className="danger" aria-label="Apagar" onClick={() => onDelete(task)}><Trash /></button>
              <button type="button" className="quiet-icon" aria-label="Duplicar" disabled={!draft.title} onClick={() => onDuplicate(draft)}><Copy /></button>
              <button type="button" className="complete" disabled={!title.trim() || saving} onClick={() => void save(!task.done)}>
                <Check /> {task.done ? 'Reabrir' : 'Concluir'}
              </button>
            </>
          )}
          <button className="primary" disabled={!title.trim() || saving}>{copy ? 'Guardar cópia' : 'Guardar'}</button>
        </div>
      </form>
    </Dialog>
  )
}
