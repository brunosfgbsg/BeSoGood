import { monthYear, type Day } from '../lib/days'
import type { SyncStatus } from '../lib/useSync'
import { Calendar, Refresh, Search, Settings } from './icons'
import { SyncNote } from './SyncNote'

export type View = 'day' | 'week' | 'month' | 'tasks'

export interface TopBarProps {
  day: Day
  onDay: (day: Day) => void
  onView: (view: View) => void
  sync: SyncStatus
  onSettings: () => void
  onSearch: () => void
  /** Vai buscar o que mudou nas tarefas e nos compromissos. */
  refresh: { run: () => void; busy: boolean }
}

const DayInput = ({ day, onDay }: Pick<TopBarProps, 'day' | 'onDay'>) => (
  <input
    type="date"
    aria-label="Ir para o dia"
    value={day}
    onClick={(e) => e.currentTarget.showPicker?.()}
    onChange={(e) => e.target.value && onDay(e.target.value)}
  />
)

/** No iPhone Duo ao alto, o mês está na faixa da hora, onde não se pode tocar. Este botão faz as vezes dele. */
export const PickDay = (props: Pick<TopBarProps, 'day' | 'onDay'>) => (
  <label className="icon pick-day">
    <Calendar />
    <DayInput {...props} />
  </label>
)

export function TopBar({ view, day, onDay, onView, sync, onSettings, onSearch, refresh }: TopBarProps & { view: Exclude<View, 'tasks'> }) {
  return (
    <div className="bar">
      <label className="month">
        {/* No mês, o nome dele já está no título. */}
        {view === 'month' ? day.slice(0, 4) : monthYear(day)}
        <DayInput day={day} onDay={onDay} />
      </label>
      <SyncNote sync={sync} onSettings={onSettings} />
      {/* No iPhone, os separadores de baixo fazem este papel. */}
      <div className="segments switch" role="group" aria-label="Vista">
        <button aria-pressed={view === 'day'} onClick={() => onView('day')}>Dia</button>
        <button aria-pressed={view === 'week'} onClick={() => onView('week')}>Semana</button>
        <button aria-pressed={view === 'month'} onClick={() => onView('month')}>Mês</button>
      </div>
      <Tools sync={sync} onSettings={onSettings} onSearch={onSearch} refresh={refresh} />
    </div>
  )
}

/** «Pesquisar», «Atualizar» e «Definições»: juntos em todas as vistas, no cabeçalho ou ao pé dos separadores. */
export function Tools({ sync, onSettings, onSearch, refresh }: Pick<TopBarProps, 'sync' | 'onSettings' | 'onSearch' | 'refresh'>) {
  const attention = !!sync.error && sync.error.reason !== 'offline'
  return (
    <>
      <button className="icon tool search-tool" aria-label="Pesquisar" onClick={onSearch}><Search /></button>
      <button className="icon tool refresh" aria-label="Atualizar" data-busy={refresh.busy || undefined}
        disabled={refresh.busy} onClick={refresh.run}>
        <Refresh />
      </button>
      <button className="icon tool" aria-label={attention ? 'Definições: a sincronização precisa de atenção' : 'Definições'}
        data-attention={attention || undefined} onClick={onSettings}>
        <Settings />
      </button>
    </>
  )
}
