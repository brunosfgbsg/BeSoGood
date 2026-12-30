import { monthYear, type Day } from '../lib/days'
import { Settings } from './icons'

export type View = 'day' | 'week' | 'unplanned'

export interface TopBarProps {
  day: Day
  onDay: (day: Day) => void
  onView: (view: View) => void
  /** A sincronização precisa de atenção nas definições. */
  attention: boolean
  onSettings: () => void
}

export function TopBar({ view, day, onDay, onView, attention, onSettings }: TopBarProps & { view: 'day' | 'week' }) {
  return (
    <div className="bar">
      <label className="month">
        {monthYear(day)}
        <input
          type="date"
          aria-label="Ir para o dia"
          value={day}
          onClick={(e) => e.currentTarget.showPicker?.()}
          onChange={(e) => e.target.value && onDay(e.target.value)}
        />
      </label>
      {/* No iPhone, os separadores de baixo fazem este papel. */}
      <div className="segments switch" role="group" aria-label="Vista">
        <button aria-pressed={view === 'day'} onClick={() => onView('day')}>Dia</button>
        <button aria-pressed={view === 'week'} onClick={() => onView('week')}>Semana</button>
      </div>
      <SettingsButton attention={attention} onSettings={onSettings} />
    </div>
  )
}

export function SettingsButton({ attention, onSettings }: Pick<TopBarProps, 'attention' | 'onSettings'>) {
  return (
    <button className="icon settings" aria-label={attention ? 'Definições: a sincronização precisa de atenção' : 'Definições'}
      data-attention={attention || undefined} onClick={onSettings}>
      <Settings />
    </button>
  )
}
