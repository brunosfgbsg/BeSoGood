import { openDB, type DBSchema, type IDBPDatabase } from 'idb'
import type { Task } from './tasks'

interface Schema extends DBSchema {
  tasks: { key: string; value: Task }
}

let connection: Promise<IDBPDatabase<Schema>> | null = null

function db() {
  connection ??= openDB<Schema>('agenda-tarefas', 1, {
    upgrade(database) {
      database.createObjectStore('tasks', { keyPath: 'id' })
    },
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

export const loadTasks = async (): Promise<Task[]> => (await db()).getAll('tasks')

export async function saveTasks(tasks: Task[]): Promise<void> {
  const tx = (await db()).transaction('tasks', 'readwrite')
  await Promise.all([...tasks.map((task) => tx.store.put(task)), tx.done])
}
