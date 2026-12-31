import { shortDate, toDay } from '../lib/days'
import { NEEDS_UPDATE, type Calendars } from '../lib/useCalendars'
import { CalendarMark } from './Events'
import { Next } from './icons'

const ACCESS: Record<string, string> = {
  owner: 'Teu', writer: 'Partilhado contigo', writerWithoutPrivateAccess: 'Partilhado contigo',
  reader: 'Só leitura', freeBusyReader: 'Só livre ou ocupado',
}

/** «hoje às 09:40» ou «28 dez às 09:40». */
export function when(time: number): string {
  const day = toDay(new Date(time))
  const hour = new Date(time).toLocaleTimeString('pt-PT', { hour: '2-digit', minute: '2-digit' })
  return `${day === toDay(new Date()) ? 'hoje' : shortDate(day)} às ${hour}`
}

export function CalendarSettings({ calendars }: { calendars: Calendars }) {
  const { available, data, busy, error, refresh, choose, forget } = calendars
  if (!available) return null
  return (
    <section className="group" id="calendarios">
      <h3>Google Calendar</h3>
      {data ? (
        <>
          <div className="row">
            <p className="hint" role="status">{busy ? 'A atualizar…' : `Atualizado ${when(data.updatedAt)}`}</p>
            <button className="small" disabled={busy} onClick={refresh}>Atualizar</button>
          </div>
          {error && <p className={error === NEEDS_UPDATE ? 'summary' : 'problem'}>{error}</p>}
          <details className="fold">
            <summary>
              <Next />
              <span>Calendários</span>
              <small>{data.calendars.filter((c) => c.shown).length} de {data.calendars.length} à vista</small>
            </summary>
            {data.calendars.map((calendar) => (
              <label className="toggle cal-choice" key={calendar.id}>
                <CalendarMark calendar={calendar} />
                <span>{calendar.name}<small>{ACCESS[calendar.role] ?? ''}</small></span>
                <input type="checkbox" role="switch" checked={calendar.shown} onChange={(e) => choose(calendar.id, e.target.checked)} />
              </label>
            ))}
            <button className="text quiet" onClick={() => void forget()}>Desligar e apagar os compromissos</button>
            <p className="hint">
              Ficam só neste dispositivo: não vão para o GitHub nem para as cópias. Podes também{' '}
              <a href="https://myaccount.google.com/connections" target="_blank" rel="noopener noreferrer">retirar o acesso no Google</a>.
            </p>
          </details>
        </>
      ) : (
        <>
          <p>Vê os teus compromissos na semana e no mês, ao pé das tarefas. A app só os lê: não pode criar, alterar nem apagar nada.</p>
          {error && <p className="problem">{error}</p>}
          <button className="primary" disabled={busy} onClick={refresh}>{busy ? 'A ler os calendários…' : 'Ligar ao Google Calendar'}</button>
          <p className="hint">
            Abre a página do Google. Confirma que o endereço é accounts.google.com antes de escreveres a password: a
            BeSoGood nunca a pede nem a vê.
          </p>
        </>
      )}
    </section>
  )
}
