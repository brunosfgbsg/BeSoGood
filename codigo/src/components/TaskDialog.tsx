import { useRef, useState } from 'react'
import { addDays, shortDate, today, weekdayShort, type Day } from '../lib/days'
import { REPEAT_NAMES } from '../lib/repeat'
import {
  deadlineFor, durationLabel, endOf, endsAfterDeadline, HALF_NAMES, MAX_HALVES, PRIORITY_NAMES,
  type Draft, type Half, type PlacedTask, type Priority, type Repeat, type Slot, type Task,
} from '../lib/tasks'
import { Dialog } from './Dialog'
import { Calendar, Close, Copy, Minus, Plus, Repeat as RepeatIcon, Tick, Trash } from './icons'

/** Numa tarefa que se repete: só esta vez, ou também todas as seguintes. */
export type Scope = 'one' | 'following'

interface Props {
  task: PlacedTask | null
  /** Uma tarefa nova que começa como cópia de outra. */
  copy: Draft | null
  start: Slot | null
  suggestedDay: Day
  /** A acumular, um bloco que já passou: a tarefa sairia logo de lá. */
  passed: (start: Slot, halves: number) => boolean
  onClose: () => void
  /** `done` só vem quando se conclui ou reabre a tarefa. */
  onSave: (draft: Draft, scope: Scope, done?: boolean) => Promise<void>
  /** Guarda o que ficou escrito ao tocar fora da janela. */
  onLeave: (draft: Draft, scope: Scope, done?: boolean) => Promise<void>
  onDelete: (task: Task, scope: Scope) => void
  onDuplicate: (draft: Draft) => void
}

const fields = ({ title, notes, deadline, deadlineAuto, start, halves, priority, repeat }: Draft): Draft => ({
  title, notes, deadline, deadlineAuto, start: start && { day: start.day, half: start.half }, halves, priority: priority ?? 0,
  // Uma série não pode acabar antes de começar.
  repeat: (start && repeat && {
    every: repeat.every, until: repeat.until && (repeat.until < start.day ? start.day : repeat.until),
  }) || null,
})
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)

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
  task, copy, start: initial, suggestedDay, passed, onClose, onSave, onLeave, onDelete, onDuplicate,
}: Props) {
  const from = task ?? copy
  const [title, setTitle] = useState(from?.title ?? '')
  const [notes, setNotes] = useState(from?.notes ?? '')
  const [start, setStart] = useState<Slot | null>(initial)
  const [halves, setHalves] = useState(from?.halves ?? 1)
  const [limit, setLimit] = useState(() => (task
    ? { deadline: task.deadline, deadlineAuto: task.deadlineAuto } : deadlineFor({ deadline: null, halves: 1, ...copy }, initial)))
  const { deadline } = limit
  const setDeadline = (deadline: Day | null) => setLimit({ deadline, deadlineAuto: false })
  const chooseStart = (start: Slot | null) => {
    setStart(start)
    // Numa concluída, o que muda é onde ficou feita.
    if (!task?.done) setLimit(deadlineFor({ ...limit, halves }, start))
  }
  /** Ao escolher um dia: se a manhã já passou e a tarde não, fica à tarde. */
  const chooseDay = (day: Day, half: Half) =>
    chooseStart({ day, half: half === 0 && passed({ day, half }, halves) && !passed({ day, half: 1 }, halves) ? 1 : half })
  const chooseHalves = (halves: number) => {
    setHalves(halves)
    // Se avançou sozinha, o bloco gravado continua a ser o de onde veio.
    if (limit.deadlineAuto && !task?.done) setLimit(deadlineFor({ ...limit, halves }, (start === initial && task?.carriedFrom) || start))
  }
  const [priority, setPriority] = useState<Priority>(from?.priority ?? 0)
  const [repeat, setRepeat] = useState<Repeat | null>(task?.rule ?? null)
  const [done, setDone] = useState(!!task?.done)
  /** Só vem preenchido se o visto mudou. Grava-se com o resto, e não ao tocar-lhe. */
  const marked = task && done !== task.done ? done : undefined
  /** À espera de saber se é só desta vez ou também das seguintes ou, a apagar, da confirmação. */
  const [asking, setAsking] = useState<'save' | 'delete' | null>(null)
  const [saving, setSaving] = useState(false)
  const end = endOf({ start, halves })
  const late = endsAfterDeadline({ start, halves, ...limit })
  // Uma tarefa que já existe não muda para um bloco passado. As concluídas podem.
  const refused = !!task && !task.done && !!start && (start.day !== initial?.day || start.half !== initial.half) && passed(start, halves)

  const draft = fields({ title: title.trim(), notes: notes.trim(), ...limit, start, halves, priority, repeat })
  const before = task && fields({ ...task, repeat: task.rule })
  const repeats = !!task?.rule
  // As já concluídas de uma série apagam-se uma a uma.
  const choices = repeats && (asking === 'save' || !task.done)
  // Mudar a própria repetição só faz sentido daqui para a frente.
  const ruleChanged = repeats && !same(before!.repeat, draft.repeat) && !!draft.start

  const save = async (scope?: Scope) => {
    if (!draft.title || saving || refused) return
    if (repeats && !scope && marked === undefined && !ruleChanged) {
      if (same(before, draft)) onClose()
      else setAsking('save')
      return
    }
    setSaving(true)
    await onSave(draft, scope ?? (ruleChanged ? 'following' : 'one'), marked)
    setSaving(false)
  }

  const titleInput = useRef<HTMLInputElement>(null)
  const leave = async () => {
    if (saving) return
    if (asking === 'delete') return onClose()
    // Fica aberta, com o aviso à vista.
    if (refused) return
    // Uma tarefa que já existe não fica sem título.
    const kept = { ...draft, title: draft.title || (task?.title ?? '') }
    if (!kept.title) {
      if (draft.notes) titleInput.current?.focus()
      else onClose()
      return
    }
    if (marked === undefined && same(before, kept)) {
      onClose()
      return
    }
    setSaving(true)
    await onLeave(kept, ruleChanged ? 'following' : 'one', marked)
    setSaving(false)
  }

  return (
    <Dialog compact calm={!!from} title={task ? 'Editar tarefa' : 'Nova Tarefa'} onClose={onClose} onOutside={() => void leave()}>
      <form onSubmit={(e) => {
        e.preventDefault()
        void save()
      }}>
        <div className="line">
          {task && (
            <button type="button" className="tick" role="checkbox" aria-checked={done} aria-label="Tarefa concluída"
              title={done ? 'Concluída' : 'Marcar como concluída'} onClick={() => setDone(!done)}><Tick /></button>
          )}
          <input ref={titleInput} className="task-title" data-done={done || undefined} aria-label="O que há para fazer" placeholder="O que há para fazer"
            value={title} onChange={(e) => setTitle(e.target.value)} autoFocus={!from} required enterKeyHint="done" autoComplete="off" />
          <button type="button" className="priority-button" data-level={priority}
            aria-label={`Prioridade: ${PRIORITY_NAMES[priority]}`} title={PRIORITY_NAMES[priority]}
            onClick={() => setPriority(((priority + 1) % 4) as Priority)}>{'!'.repeat(priority || 1)}</button>
          <button type="button" className="icon" aria-label="Fechar" onClick={onClose}><Close /></button>
        </div>

        <div className="line">
          <DateChip label="Dia em que a faço" value={start?.day ?? null}
            text={start ? `${weekdayShort(start.day)}, ${chipDate(start.day)}` : 'Sem bloco'}
            onChange={(day) => chooseDay(day, start?.half ?? initial?.half ?? 0)}
            clearLabel="Deixar sem bloco" onClear={() => chooseStart(null)} />
          {start ? (
            <div className="segments">
              {([0, 1] as Half[]).map((half) => (
                <label key={half}>
                  <input type="radio" name="half" checked={start.half === half} onChange={() => chooseStart({ ...start, half })} />
                  <span>{HALF_NAMES[half]}</span>
                </label>
              ))}
            </div>
          ) : (
            <button type="button" className="chip" onClick={() => (initial ? chooseStart(initial) : chooseDay(suggestedDay, 0))}>
              {weekdayShort(suggestedDay)}, {chipDate(suggestedDay)}
            </button>
          )}
        </div>

        <div className="line">
          <div className="chip stepper" role="group" aria-label="Duração">
            <button type="button" aria-label="Menos meio dia" disabled={halves === 1}
              onClick={() => chooseHalves(halves - 1)}><Minus /></button>
            <output>{durationLabel(halves)}</output>
            <button type="button" aria-label="Mais meio dia" disabled={halves === MAX_HALVES}
              onClick={() => chooseHalves(halves + 1)}><Plus /></button>
          </div>
          <DateChip label="Data limite" value={deadline} text={deadline ? `Até ${chipDate(deadline)}` : 'Sem limite'}
            onChange={setDeadline} clearLabel="Tirar a data limite" onClear={() => setDeadline(null)} />
        </div>

        {start && !task?.done && (
          <div className="line">
            <div className="chip">
              <label>
                <RepeatIcon />
                <span>{repeat ? REPEAT_NAMES[repeat.every] : 'Não repete'}</span>
                <select aria-label="Repetir" value={repeat?.every ?? ''}
                  onChange={(e) => setRepeat(e.target.value
                    ? { every: e.target.value as Repeat['every'], until: repeat?.until ?? null } : null)}>
                  <option value="">Não repete</option>
                  {Object.entries(REPEAT_NAMES).map(([value, name]) => <option key={value} value={value}>{name}</option>)}
                </select>
              </label>
            </div>
            {repeat && (
              <DateChip label="Repetir até" value={repeat.until} text={repeat.until ? `Até ${chipDate(repeat.until)}` : 'Sem fim'}
                onChange={(until) => setRepeat({ ...repeat, until })}
                clearLabel="Repetir sem fim" onClear={() => setRepeat({ ...repeat, until: null })} />
            )}
          </div>
        )}

        {task?.since && start === initial && (
          <p className="ends">
            Avançou de {weekdayShort(task.since.day)}, {chipDate(task.since.day)}, {HALF_NAMES[task.since.half].toLowerCase()}.
          </p>
        )}
        {refused && (
          <p className="ends" data-late role="alert">Esse bloco já passou. Com o modo acumular ligado, a tarefa não pode ir para lá.</p>
        )}
        {end && !refused && !task?.done && (halves > 1 || late) && (
          <p className="ends" data-late={late || undefined}>
            Acaba {weekdayShort(end.day)}, {chipDate(end.day)}, {end.half === 0 ? 'de manhã' : 'à tarde'}.
            {late && ' Passa da data limite.'}
          </p>
        )}

        <textarea aria-label="Notas" placeholder="Notas" rows={1} value={notes} onChange={(e) => setNotes(e.target.value)} />

        {asking ? (
          <div className="ask" role="group" aria-label={asking === 'save' ? 'Guardar' : 'Apagar'}>
            <p>{asking === 'save' ? 'Guardar as alterações:' : choices ? 'Apagar:' : 'Apagar esta tarefa?'}</p>
            <div className="line actions">
              {!choices && <button type="button" className="secondary" onClick={() => setAsking(null)}>Cancelar</button>}
              {(choices ? ['one', 'following'] as const : ['one'] as const).map((scope) => (
                <button key={scope} type="button" className={asking === 'delete' ? 'danger' : scope === 'one' ? 'primary' : 'secondary'}
                  disabled={saving}
                  onClick={() => (asking === 'delete' ? onDelete(task!, scope) : void save(scope))}>
                  {!choices ? 'Apagar' : scope === 'one' ? 'Só desta vez' : 'Esta e as seguintes'}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="line actions">
            {task && (
              <>
                <button type="button" className="danger" aria-label="Apagar"
                  onClick={() => setAsking('delete')}><Trash /></button>
                <button type="button" className="quiet-icon" aria-label="Duplicar" disabled={!draft.title}
                  onClick={() => onDuplicate({ ...draft, repeat: null })}><Copy /></button>
              </>
            )}
            <button className="primary" disabled={!draft.title || saving || refused}>{copy ? 'Guardar cópia' : 'Guardar'}</button>
          </div>
        )}
      </form>
    </Dialog>
  )
}
