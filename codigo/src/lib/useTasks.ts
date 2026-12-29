import { useCallback, useEffect, useRef, useState } from 'react'
import { loadTasks, saveTasks } from './db'
import { mergeTasks, type Task } from './tasks'

export function useTasks(onError: (message: string) => void) {
  const [tasks, setTasks] = useState<Task[] | null>(null)
  const current = useRef<Task[]>([])
  const report = useRef(onError)
  report.current = onError

  const show = (next: Task[]) => {
    current.current = next
    setTasks(next)
  }

  const load = useCallback(async () => {
    try {
      const stored = await loadTasks()
      show(mergeTasks(current.current, stored).tasks)
    } catch {
      show(current.current)
      report.current('Não foi possível abrir as tarefas guardadas neste dispositivo.')
    }
  }, [])

  useEffect(() => {
    void load()
    // Apanha o que tiver sido mudado noutro separador.
    const refresh = () => document.visibilityState === 'visible' && void load()
    document.addEventListener('visibilitychange', refresh)
    return () => document.removeEventListener('visibilitychange', refresh)
  }, [load])

  /** Só mostra a alteração depois de estar mesmo guardada. */
  const save = useCallback(async (changed: Task[]): Promise<boolean> => {
    try {
      await saveTasks(changed)
    } catch {
      report.current('Não foi possível guardar. Tenta outra vez.')
      return false
    }
    show(mergeTasks(current.current, changed).tasks)
    return true
  }, [])

  /** As tarefas como estão guardadas, incluindo o que mudou noutro separador. */
  const read = useCallback(async () => mergeTasks(current.current, await loadTasks()).tasks, [])

  return { tasks, save, read }
}
