import { openDB, type DBSchema, type IDBPDatabase } from 'idb'
import { pack, unpack, type CalendarData, type StoredCalendars } from './calendar'
import type { Connection } from './github'
import { isNewer, type Task } from './tasks'

interface TaskSchema extends DBSchema {
  tasks: { key: string; value: Task }
}
// Vive à parte das tarefas, para não obrigar a mudar a base de dados que já está nos dispositivos.
interface SyncSchema extends DBSchema {
  connection: { key: string; value: Connection }
}
interface CalendarSchema extends DBSchema {
  calendars: { key: string; value: StoredCalendars }
}

function lazy<S extends DBSchema>(name: string, create: (db: IDBPDatabase<S>) => void) {
  let connection: Promise<IDBPDatabase<S>> | null = null
  return () => {
    connection ??= openDB<S>(name, 1, {
      upgrade: create,
      // O iOS pode fechar a ligação com a app em segundo plano: abre-se outra.
      terminated() {
        connection = null
      },
    }).catch((error) => {
      connection = null
      throw error
    })
    return connection
  }
}

const tasksDb = lazy<TaskSchema>('agenda-tarefas', (db) => db.createObjectStore('tasks', { keyPath: 'id' }))
const syncDb = lazy<SyncSchema>('besogood-ligacao', (db) => db.createObjectStore('connection'))
const calendarDb = lazy<CalendarSchema>('besogood-calendarios', (db) => db.createObjectStore('calendars'))

export const loadTasks = async (): Promise<Task[]> => (await tasksDb()).getAll('tasks')

/** Nunca troca uma tarefa por uma versão mais antiga, mesmo com a app aberta em dois separadores. */
export async function saveTasks(tasks: Task[]): Promise<void> {
  const tx = (await tasksDb()).transaction('tasks', 'readwrite')
  await Promise.all([
    ...tasks.map(async (task) => {
      const existing = await tx.store.get(task.id)
      if (!existing || isNewer(task, existing)) await tx.store.put(task)
    }),
    tx.done,
  ])
}

export const loadConnection = async () => (await syncDb()).get('connection', 'github')
export const saveConnection = async (connection: Connection) => {
  await (await syncDb()).put('connection', connection, 'github')
}
export const forgetConnection = async () => {
  await (await syncDb()).delete('connection', 'github')
}

// Os compromissos ficam só neste dispositivo: a sincronização e as cópias não passam por aqui.
export const loadCalendars = async (): Promise<CalendarData | undefined> => {
  const stored = await (await calendarDb()).get('calendars', 'google')
  return stored && unpack(stored)
}
export const saveCalendars = async (data: CalendarData) => {
  await (await calendarDb()).put('calendars', pack(data), 'google')
}
export const forgetCalendars = async () => {
  await (await calendarDb()).delete('calendars', 'google')
}
