import { today } from './days'
import { isTask, type Task } from './tasks'

const FORMAT = 'besogood'

export const serialize = (tasks: Task[]): string =>
  JSON.stringify({ format: FORMAT, version: 1, exportedAt: new Date().toISOString(), tasks }, null, 2)

/** Lê uma cópia. Se alguma tarefa estiver estragada, recusa o ficheiro inteiro. */
export function parse(text: string): Task[] {
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    throw new Error('Este ficheiro não é uma cópia da BeSoGood.')
  }
  const backup = data as { format?: unknown; version?: unknown; tasks?: unknown } | null
  if (backup?.format !== FORMAT || !Array.isArray(backup.tasks))
    throw new Error('Este ficheiro não é uma cópia da BeSoGood.')
  if (backup.version !== 1) throw new Error('Esta cópia foi feita por uma versão mais recente da app.')
  if (!backup.tasks.every(isTask)) throw new Error('A cópia está danificada. Nada foi importado.')
  return backup.tasks
}

/** Devolve false se a pessoa fechar a folha de partilha. */
export async function exportTasks(tasks: Task[]): Promise<boolean> {
  const file = new File([serialize(tasks)], `besogood-${today()}.json`, { type: 'application/json' })
  // No iPhone e no iPad, a folha de partilha permite guardar em Ficheiros.
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] })
      return true
    } catch (error) {
      if ((error as Error).name === 'AbortError') return false
    }
  }
  const url = URL.createObjectURL(file)
  const link = document.createElement('a')
  link.href = url
  link.download = file.name
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
  return true
}
