import { useSyncExternalStore } from 'react'
import type { SyncStatus } from '../lib/useSync'

const RECENT = 60_000

function watchNetwork(update: () => void) {
  addEventListener('online', update)
  addEventListener('offline', update)
  return () => {
    removeEventListener('online', update)
    removeEventListener('offline', update)
  }
}

function label({ repo, error, pending, busy, syncedAt }: SyncStatus, online: boolean): string {
  if (!repo) return 'Só neste dispositivo'
  if (!online || error?.reason === 'offline') return 'Sem rede, guardado aqui'
  if (error) return 'Sincronização com erro'
  // A verificação de rotina, a cada 30 segundos, não faz piscar o texto.
  if (pending || !syncedAt || (busy && Date.now() - syncedAt > RECENT)) return 'A sincronizar…'
  return 'Sincronizado'
}

/** Estado da sincronização, em letra pequena ao lado do título. Tocar abre as definições. */
export function SyncNote({ sync, onSettings }: { sync: SyncStatus; onSettings: () => void }) {
  const online = useSyncExternalStore(watchNetwork, () => navigator.onLine)
  const failed = online && !!sync.error && sync.error.reason !== 'offline'
  return (
    <button className="sync-note" data-failed={failed || undefined} onClick={onSettings}>
      {label(sync, online)}
    </button>
  )
}
