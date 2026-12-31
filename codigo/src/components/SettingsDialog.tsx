import { useState } from 'react'
import { exportTasks, parse } from '../lib/backup'
import { accumulates, mergeTasks, SHARED_SETTINGS, type Task } from '../lib/tasks'
import { chooseTheme, themeChoice, type ThemeChoice } from '../lib/theme'
import { installLatest, VERSION } from '../lib/updates'
import type { Sync } from '../lib/useSync'
import type { Calendars } from '../lib/useCalendars'
import { CalendarSettings } from './CalendarSettings'
import { Dialog } from './Dialog'
import { SyncSettings } from './SyncSettings'

const THEMES: [ThemeChoice, string][] = [['auto', 'Automático'], ['light', 'Claro'], ['dark', 'Escuro']]

interface Props {
  sync: Sync
  calendars: Calendars
  tasks: Task[]
  save: (tasks: Task[]) => Promise<boolean>
  onAccumulate: (on: boolean) => void
  onClose: () => void
}

export function SettingsDialog({ sync, calendars, tasks, save, onAccumulate, onClose }: Props) {
  const [theme, setTheme] = useState(themeChoice)
  const [status, setStatus] = useState('')
  const [writing, setWriting] = useState(false)
  const [busy, setBusy] = useState(false)
  const [imported, setImported] = useState('')

  const update = async () => {
    setBusy(true)
    setStatus('A procurar…')
    try {
      const published = await installLatest(() => setStatus('A instalar. A app vai reiniciar.'))
      setStatus(
        published === VERSION
          ? 'Já tens a versão mais recente.'
          : `A ${published} ainda está a ser publicada. Tenta daqui a uns minutos.`,
      )
    } catch {
      setStatus('Não foi possível atualizar. Confirma se tens internet e tenta outra vez.')
    }
    setBusy(false)
  }

  const importFile = async (file: File) => {
    try {
      const { changed } = mergeTasks(tasks, parse(await file.text()))
      if (changed.length > 0 && !(await save(changed))) {
        setImported('Não foi possível guardar. Tenta outra vez.')
        return
      }
      const count = changed.filter((task) => task.id !== SHARED_SETTINGS).length
      setImported(
        count === 0 ? 'A cópia não tinha nada de novo'
          : count === 1 ? '1 tarefa importada' : `${count} tarefas importadas`,
      )
    } catch (error) {
      setImported((error as Error).message)
    }
  }

  return (
    <Dialog title="Definições" onClose={onClose} onOutside={!writing ? onClose : undefined}>
      <section className="group">
        <h3 id="theme">Aspeto</h3>
        <div className="segments" role="radiogroup" aria-labelledby="theme">
          {THEMES.map(([value, label]) => (
            <label key={value}>
              <input type="radio" name="theme" checked={theme === value}
                onChange={() => {
                  setTheme(value)
                  chooseTheme(value)
                }} />
              <span>{label}</span>
            </label>
          ))}
        </div>
        {theme === 'auto' && <p className="hint">Segue o modo claro ou escuro deste dispositivo.</p>}
      </section>

      <section className="group">
        <h3>Tarefas por concluir</h3>
        <label className="toggle">
          Acumular para o presente
          <input type="checkbox" role="switch" checked={accumulates(tasks)}
            onChange={(e) => onAccumulate(e.target.checked)} />
        </label>
        <p className="hint">
          O que não foi concluído avança sozinho, até a última parte da tarefa ficar no bloco atual: às 13:00 se acabava de manhã, à meia-noite se acabava à tarde. Se desligares, cada tarefa
          fica no bloco onde estava antes do último avanço. As concluídas não mudam.{sync.repo && ' Vale para todos os teus dispositivos.'}
        </p>
      </section>

      <CalendarSettings calendars={calendars} />

      <SyncSettings sync={sync} onWriting={setWriting} />

      <section className="group">
        <h3>Atualizações</h3>
        <p>Estás a usar a versão {VERSION}.</p>
        <button className="primary" disabled={busy} onClick={() => void update()}>Procurar atualizações</button>
        <p className="hint" role="status">{status}</p>
      </section>

      <section className="group">
        <h3>Cópia de segurança</h3>
        <p>
          {sync.repo
            ? 'Um ficheiro com todas as tarefas, para guardares onde quiseres.'
            : 'Sem sincronização, as tarefas só existem neste dispositivo. Guarda uma cópia de vez em quando.'}
        </p>
        <div className="buttons">
          <button className="secondary" onClick={() => void exportTasks(tasks)}>Exportar cópia</button>
          <label className="secondary">
            Importar cópia
            <input type="file" accept=".json,application/json"
              onChange={(e) => {
                const file = e.target.files?.[0]
                // Para se poder escolher o mesmo ficheiro outra vez.
                if (file) void importFile(file).finally(() => { e.target.value = '' })
              }} />
          </label>
        </div>
        <p role="status">{imported}</p>
        <p className="hint">
          O ficheiro não está encriptado: quem o abrir consegue ler as tarefas. Importar junta as tarefas da cópia às
          que já cá estão, sem apagar nada.
        </p>
      </section>

      {/* Os créditos são iguais em todas as apps do Bruno e ficam sempre em inglês. */}
      <footer className="credits" lang="en">
        BeSoGood {VERSION} · Designed and Developed by Bruno S. Gonçalves
      </footer>
    </Dialog>
  )
}
