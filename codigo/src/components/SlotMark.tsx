import { shortDate, weekdayShort, type Day } from '../lib/days'
import { HALF_NAMES, type Task } from '../lib/tasks'

/**
 * Se a tarefa já tem bloco. Com bloco, um dia em miniatura com a metade ocupada a cheio, e a data;
 * sem bloco, o mesmo dia vazio e a tracejado.
 */
export const SlotMark = ({ task: { start }, now }: { task: Task; now: Day }) => (
  <span className="slot-mark" data-free={!start || undefined}>
    <svg viewBox="0 0 24 14" width="24" height="14" aria-hidden="true">
      <rect x="1" y="1" width="22" height="12" rx="2.5" fill="none" stroke="currentColor" strokeWidth="1.6"
        strokeDasharray={start ? undefined : '3 2.4'} />
      {start && <path d={start.half === 0 ? 'M12 1v12H3.5A2.5 2.5 0 011 10.5v-7A2.5 2.5 0 013.5 1z' : 'M12 1v12h8.5a2.5 2.5 0 002.5-2.5v-7A2.5 2.5 0 0020.5 1z'} fill="currentColor" />}
    </svg>
    {start ? `${weekdayShort(start.day)}, ${shortDate(start.day, now)}, ${HALF_NAMES[start.half].toLowerCase()}` : 'Sem bloco'}
  </span>
)
