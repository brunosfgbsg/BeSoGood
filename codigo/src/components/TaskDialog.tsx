import { useRef, useState } from 'react'
import { longDate, shortDate, type Day } from '../lib/days'
import {
  durationLabel, endOf, endsAfterDeadline, HALF_HOURS, HALF_NAMES, MAX_HALVES,
  type Draft, type Half, type Slot, type Task,
} from '../lib/tasks'
import { Dialog } from './Dialog'
import { Check, Minus, Plus, Trash } from './icons'

interface Props {
  task: Task | null
  start: Slot | null
  suggestedDay: Day
  onClose: () => void
  /** `done` só vem quando se conclui ou reabre a tarefa. */
  onSave: (draft: Draft, done?: boolean) => Promise<void>
  /** Guarda o que ficou escrito ao tocar fora da janela, com a possibilidade de anular. */
  onLeave: (draft: Draft) => Promise<void>
  onDelete: (task: Task) => void
}

export function TaskDialog({ task, start: initial, suggestedDay, onClose, onSave, onLeave, onDelete }: Props) {
  const [title, setTitle] = useState(task?.title ?? '')
  const [notes, setNotes] = useState(task?.notes ?? '')
  const [deadline, setDeadline] = useState<Day | null>(task?.deadline ?? null)
  const [start, setStart] = useState<Slot | null>(initial)
  const [halves, setHalves] = useState(task?.halves ?? 1)
  const [saving, setSaving] = useState(false)
  const end = endOf({ start, halves })
  const late = endsAfterDeadline({ start, halves, deadline })

  const save = async (done?: boolean) => {
    if (!title.trim() || saving) return
    setSaving(true)
    await onSave({ title: title.trim(), notes: notes.trim(), deadline, start, halves }, done)
    setSaving(false)
  }

  const titleInput = useRef<HTMLInputElement>(null)
  const leave = async () => {
    if (saving) return
    // Uma tarefa que já existe não fica sem título.
    const draft = { title: title.trim() || (task?.title ?? ''), notes: notes.trim(), deadline, start, halves }
    if (!draft.title) {
      if (draft.notes) titleInput.current?.focus()
      else onClose()
      return
    }
    const before = task && { title: task.title, notes: task.notes, deadline: task.deadline, start: task.start && { day: task.start.day, half: task.start.half }, halves: task.halves }
    if (before && JSON.stringify(before) === JSON.stringify({ ...draft, start: start && { day: start.day, half: start.half } })) {
      onClose()
      return
    }
    setSaving(true)
    await onLeave(draft)
    setSaving(false)
  }

  return (
    <Dialog title={task ? 'Editar tarefa' : 'Nova tarefa'} onClose={onClose} onOutside={() => void leave()}>
      <form onSubmit={(e) => {
        e.preventDefault()
        void save()
      }}>
        {task && (
          <div className="buttons">
            <button type="button" className="complete" disabled={!title.trim() || saving} onClick={() => void save(!task.done)}>
              <Check /> {task.done ? 'Voltar a abrir' : 'Concluir'}
            </button>
            <button type="button" className="danger" onClick={() => onDelete(task)}><Trash /> Apagar</button>
          </div>
        )}
        <label className="field">
          O que há para fazer
          <input ref={titleInput} value={title} onChange={(e) => setTitle(e.target.value)} autoFocus={!task}
            required enterKeyHint="done" autoComplete="off" />
        </label>

        <fieldset>
          <legend>Quando a faço</legend>
          <div className="segments">
            <label>
              <input type="radio" name="planned" checked={!start} onChange={() => setStart(null)} />
              <span>Por planear</span>
            </label>
            <label>
              <input type="radio" name="planned" checked={!!start}
                onChange={() => setStart(initial ?? { day: suggestedDay, half: 0 })} />
              <span>Num dia</span>
            </label>
          </div>
          {start && (
            <div className="when">
              <input type="date" aria-label="Dia em que a faço" value={start.day} required
                onChange={(e) => e.target.value && setStart({ ...start, day: e.target.value })} />
              <div className="segments">
                {([0, 1] as Half[]).map((half) => (
                  <label key={half}>
                    <input type="radio" name="half" checked={start.half === half}
                      onChange={() => setStart({ ...start, half })} />
                    <span>{HALF_NAMES[half]} <small>{HALF_HOURS[half]}</small></span>
                  </label>
                ))}
              </div>
            </div>
          )}
        </fieldset>

        <div className="row">
          <span id="duration">Duração</span>
          <div className="stepper" role="group" aria-labelledby="duration">
            <button type="button" aria-label="Menos meio dia" disabled={halves === 1}
              onClick={() => setHalves(halves - 1)}><Minus /></button>
            <output>{durationLabel(halves)}</output>
            <button type="button" aria-label="Mais meio dia" disabled={halves === MAX_HALVES}
              onClick={() => setHalves(halves + 1)}><Plus /></button>
          </div>
        </div>

        <div className="row">
          <label htmlFor="deadline">Data limite</label>
          <div className="deadline">
            {deadline && <button type="button" className="text" onClick={() => setDeadline(null)}>Tirar</button>}
            <input id="deadline" type="date" value={deadline ?? ''}
              onChange={(e) => setDeadline(e.target.value || null)} />
          </div>
        </div>

        {end && (halves > 1 || late) && (
          <p className="summary" data-late={late || undefined}>
            Acaba {longDate(end.day).toLowerCase()}, {end.half === 0 ? 'de manhã' : 'à tarde'}.
            {late && ` Passa da data limite, ${shortDate(deadline!)}.`}
          </p>
        )}

        <label className="field">
          Notas
          <textarea rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} />
        </label>

        <div className="buttons">
          <button className="primary" disabled={!title.trim() || saving}>Guardar</button>
        </div>
      </form>
    </Dialog>
  )
}
