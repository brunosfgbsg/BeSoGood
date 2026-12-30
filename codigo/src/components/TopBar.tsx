import { monthYear, type Day } from '../lib/days'
import type { SyncStatus } from '../lib/useSync'
import { Calendar, Settings } from './icons'
import { SyncNote } from './SyncNote'

export type View = 'day' | 'week' | 'tasks'

export interface TopBarProps {
  day: Day
  onDay: (day: Day) => void
  onView: (view: View) => void
  sync: SyncStatus
  onSettings: () => void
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

export function TopBar({ view, day, onDay, onView, sync, onSettings }: TopBarProps & { view: 'day' | 'week' }) {
  return (
    <div className="bar">
      <label className="month">
        {monthYear(day)}
        <DayInput day={day} onDay={onDay} />
      </label>
      <SyncNote sync={sync} onSettings={onSettings} />
      {/* No iPhone, os separadores de baixo fazem este papel. */}
      <div className="segments switch" role="group" aria-label="Vista">
        <button aria-pressed={view === 'day'} onClick={() => onView('day')}>Dia</button>
        <button aria-pressed={view === 'week'} onClick={() => onView('week')}>Semana</button>
      </div>
      <SettingsButton sync={sync} onSettings={onSettings} />
    </div>
  )
}

export function SettingsButton({ sync, onSettings }: Pick<TopBarProps, 'sync' | 'onSettings'>) {
  const attention = !!sync.error && sync.error.reason !== 'offline'
  return (
    <button className="icon settings" aria-label={attention ? 'Definições: a sincronização precisa de atenção' : 'Definições'}
      data-attention={attention || undefined} onClick={onSettings}>
      <Settings />
    </button>
  )
}
