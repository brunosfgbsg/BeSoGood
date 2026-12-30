import { useCallback, useEffect, useRef, useState } from 'react'
import { forgetConnection, loadConnection, saveConnection } from './db'
import { connect as openRepo, SyncError, syncOnce, type Access, type Connection } from './github'
import type { Task } from './tasks'

export interface SyncStatus {
  /** Repositório ligado; null se a sincronização estiver desligada. */
  repo: string | null
  busy: boolean
  error: SyncError | null
  /** Quando ficou tudo igual ao GitHub pela última vez, desde que a app abriu. */
  syncedAt: number | null
  /** Há alterações deste dispositivo por enviar. */
  pending: boolean
}

export interface Sync extends SyncStatus {
  connect: (access: Access, password: string) => Promise<void>
  /** Volta a abrir o repositório já ligado, só com a password. */
  unlock: (password: string) => Promise<void>
  disconnect: () => Promise<void>
  /** Sincroniza já, e diz se falhou. */
  now: () => Promise<SyncError | null>
}

const EVERY = 30_000
const AFTER_ERROR = 300_000

export function useSync(
  getLocal: () => Promise<Task[]>, receive: (changed: Task[]) => Promise<boolean>,
): Sync & { changed: () => void } {
  const [status, setStatus] = useState<SyncStatus>({
    repo: null, busy: false, error: null, syncedAt: null, pending: false,
  })
  const connection = useRef<Connection | null>(null)
  const running = useRef<Promise<void> | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const edits = useRef(0)
  const last = useRef<{ at: number; error: SyncError | null }>({ at: 0, error: null })
  const io = useRef({ getLocal, receive })
  io.current = { getLocal, receive }

  const run = useCallback((): Promise<void> => {
    clearTimeout(timer.current)
    timer.current = undefined
    const current = connection.current
    if (!current) return Promise.resolve()
    // Já está a correr: espera por essa e corre outra vez, para apanhar o que mudou.
    if (running.current) return running.current.then(run)
    const job = (async () => {
      setStatus((s) => ({ ...s, busy: true }))
      const seen = edits.current
      let error: SyncError | null = null
      try {
        // Se entretanto se desligou, não mexe nas tarefas do dispositivo.
        await syncOnce(current, () => io.current.getLocal(), async (changed) =>
          connection.current === current && io.current.receive(changed))
      } catch (e) {
        error = e instanceof SyncError ? e : new SyncError('A sincronização falhou. A app tenta outra vez mais tarde.')
      }
      running.current = null
      if (connection.current !== current) return
      last.current = { at: Date.now(), error }
      setStatus((s) => ({
        ...s, busy: false, error,
        ...(!error && { syncedAt: Date.now(), pending: edits.current !== seen }),
      }))
    })()
    running.current = job
    return job
  }, [])

  const schedule = useCallback((delay: number) => {
    clearTimeout(timer.current)
    timer.current = setTimeout(() => void run(), delay)
  }, [run])

  const changed = useCallback(() => {
    if (!connection.current) return
    edits.current++
    setStatus((s) => ({ ...s, pending: true }))
    schedule(1500)
  }, [schedule])

  useEffect(() => {
    let alive = true
    loadConnection().then((saved) => {
      if (!alive || !saved || connection.current) return
      connection.current = saved
      setStatus((s) => ({ ...s, repo: saved.repo }))
      void run()
    }).catch(() => {})

    const onVisibility = () => {
      // Ao sair da app, envia já o que estava à espera; ao voltar, procura o que mudou.
      if (document.visibilityState === 'visible' || timer.current !== undefined) void run()
    }
    const onOnline = () => void run()
    const poll = setInterval(() => {
      if (document.visibilityState !== 'visible' || !navigator.onLine || running.current) return
      const wait = last.current.error && last.current.error.reason !== 'offline' ? AFTER_ERROR : EVERY
      if (Date.now() - last.current.at >= wait - 1000) void run()
    }, EVERY)
    document.addEventListener('visibilitychange', onVisibility)
    addEventListener('online', onOnline)
    return () => {
      alive = false
      clearInterval(poll)
      clearTimeout(timer.current)
      document.removeEventListener('visibilitychange', onVisibility)
      removeEventListener('online', onOnline)
    }
  }, [run])

  const start = async (access: Access, password: string) => {
    const next = await openRepo(access, password)
    await saveConnection(next)
    connection.current = next
    setStatus({ repo: next.repo, busy: false, error: null, syncedAt: null, pending: false })
    await run()
  }

  return {
    ...status,
    changed,
    connect: start,
    unlock: async (password) => {
      if (connection.current) await start({ repo: connection.current.repo, token: connection.current.token }, password)
    },
    disconnect: async () => {
      await forgetConnection()
      connection.current = null
      clearTimeout(timer.current)
      timer.current = undefined
      last.current = { at: 0, error: null }
      setStatus({ repo: null, busy: false, error: null, syncedAt: null, pending: false })
    },
    now: async () => {
      await run()
      return last.current.error
    },
  }
}
