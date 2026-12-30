import { PRIORITY_NAMES, type Task } from '../lib/tasks'

/** Os pontos de exclamação antes do título. */
export const PriorityMark = ({ task }: { task: Task }) =>
  task.priority ? (
    <b className="priority" role="img" aria-label={PRIORITY_NAMES[task.priority]}>{'!'.repeat(task.priority)}</b>
  ) : null
