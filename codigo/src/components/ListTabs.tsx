import type { PlacedTask } from '../lib/tasks'

export type ListName = 'missed' | 'planned' | 'done'
export type Lists = Record<ListName, PlacedTask[]>

const NAMES: Record<ListName, string> = { missed: 'Por fazer', planned: 'Planeadas', done: 'Concluídas' }
export const EMPTY: Record<ListName, string> = {
  missed: 'Nada ficou para trás.',
  planned: 'Escreve aqui o que tens para fazer e escolhe o bloco mais tarde.',
  done: 'Ainda não há tarefas concluídas.',
}

export interface ListChoice { lists: Lists; list: ListName; onList: (list: ListName) => void }

export const ListTabs = ({ names, lists, list, onList }: ListChoice & { names: ListName[] }) => (
  <div className="segments lists" role="group" aria-label="Lista">
    {names.map((name) => (
      <button key={name} aria-pressed={list === name} onClick={() => onList(name)}>
        {NAMES[name]} <small>{lists[name].length}</small>
      </button>
    ))}
  </div>
)
