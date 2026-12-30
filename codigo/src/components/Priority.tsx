import { REPEAT_NAMES } from '../lib/repeat'
import { PRIORITY_NAMES, type PlacedTask, type Task } from '../lib/tasks'
import { Repeat } from './icons'

/** Os pontos de exclamação antes do título. */
export const PriorityMark = ({ task }: { task: Task }) =>
  task.priority ? (
    <b className="priority" role="img" aria-label={PRIORITY_NAMES[task.priority]}>{'!'.repeat(task.priority)}</b>
  ) : null

/** O sinal de que a tarefa se repete, entre os dados por baixo do título. */
export const RepeatMark = ({ task }: { task: PlacedTask }) =>
  task.rule ? (
    <span className="repeat" role="img" aria-label={REPEAT_NAMES[task.rule.every]}><Repeat /></span>
  ) : null
