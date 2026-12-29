import { useRef, useState } from 'react'
import { SyncError } from '../lib/github'
import type { Sync } from '../lib/useSync'

const OWNER = location.hostname.endsWith('.github.io') ? location.hostname.split('.')[0] : 'brunosfgbsg'
const REPO = 'BeSoGood-cofre'
const MIN_PASSWORD = 10

const repoLink = `https://github.com/new?${new URLSearchParams({ name: REPO, visibility: 'private' })}`
const tokenLink = `https://github.com/settings/personal-access-tokens/new?${new URLSearchParams({
  name: REPO, target_name: OWNER, expires_in: '365', contents: 'write',
})}`

interface Props {
  sync: Sync
  /** Avisa que há algo escrito que se perdia ao fechar a janela. */
  onWriting: (writing: boolean) => void
}

function summary({ busy, error, syncedAt, pending }: Sync): string {
  if (busy) return 'A sincronizar…'
  if (error?.reason === 'offline') return 'Sem internet. As alterações ficam neste dispositivo e seguem quando ela voltar.'
  if (error) return ''
  if (pending) return 'Há alterações por enviar.'
  if (!syncedAt) return ''
  const time = new Date(syncedAt).toLocaleTimeString('pt-PT', { hour: '2-digit', minute: '2-digit' })
  return `Está tudo sincronizado, às ${time}.`
}

export function SyncSettings({ sync, onWriting }: Props) {
  const [repo, setRepo] = useState(`${OWNER}/${REPO}`)
  const [token, setToken] = useState('')
  const [password, setPassword] = useState('')
  const [visible, setVisible] = useState(false)
  const [connecting, setConnecting] = useState(false)
  const [problem, setProblem] = useState('')
  const section = useRef<HTMLElement>(null)
  const locked = !!sync.repo && sync.error?.reason === 'password'

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (connecting) return
    const cleanRepo = repo.trim().replace(/^https:\/\/github\.com\//, '').replace(/(\.git)?\/*$/, '')
    if (!locked && !/^[\w.-]+\/[\w.-]+$/.test(cleanRepo)) return setProblem('O repositório escreve-se dono/nome.')
    if (!locked && !/^[\w-]+$/.test(token.trim())) return setProblem('Confirma a chave de acesso: não tem o formato certo.')
    if (password.trim().length < MIN_PASSWORD)
      return setProblem(`A password precisa de pelo menos ${MIN_PASSWORD} caracteres.`)
    setProblem('')
    setConnecting(true)
    try {
      if (locked) await sync.unlock(password)
      else await sync.connect({ repo: cleanRepo, token: token.trim() }, password)
      setToken('')
      setPassword('')
      setVisible(false)
      onWriting(false)
      // O formulário desapareceu: mostra o resultado em vez do fundo das definições.
      section.current?.scrollIntoView({ block: 'start' })
    } catch (error) {
      setProblem(error instanceof SyncError ? error.message : 'Não foi possível ligar. Nada foi alterado. Tenta outra vez.')
    }
    setConnecting(false)
  }

  return (
    <section className="group" ref={section}>
      <h3>Sincronização</h3>

      {sync.repo && (
        <>
          <p>Ligado a {sync.repo}. As tarefas vão encriptadas.</p>
          <p className="hint" role="status">{summary(sync)}</p>
          {sync.error && sync.error.reason !== 'offline' && <p className="problem">{sync.error.message}</p>}
        </>
      )}

      {(!sync.repo || locked) && (
        <form onSubmit={submit} onChange={() => onWriting(true)}>
          {!locked && (
            <>
              <p>Para teres as mesmas tarefas no iPhone, no iPad e no Mac, guardadas no teu GitHub e encriptadas:</p>
              <ol>
                <li><a href={repoLink} target="_blank" rel="noopener noreferrer">Cria o repositório privado</a>. Só é preciso uma vez.</li>
                <li>
                  <a href={tokenLink} target="_blank" rel="noopener noreferrer">Cria a chave de acesso</a>. Em «Repository
                  access», escolhe «Only select repositories» e só esse repositório. Em «Contents», «Read and write».
                </li>
                <li>Preenche aqui. A password é a mesma em todos os dispositivos.</li>
              </ol>
              <label className="field">
                Repositório
                <input value={repo} onChange={(e) => setRepo(e.target.value)} autoComplete="off" autoCapitalize="none"
                  spellCheck={false} required />
              </label>
              <label className="field">
                Chave de acesso
                <input type="password" value={token} onChange={(e) => setToken(e.target.value)} autoComplete="off"
                  placeholder="github_pat_…" required />
              </label>
            </>
          )}
          <input type="text" autoComplete="username" value="BeSoGood" readOnly hidden />
          <label className="field">
            Password
            <input type={visible ? 'text' : 'password'} value={password} onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password" autoCapitalize="none" required />
          </label>
          <label className="check">
            <input type="checkbox" checked={visible} onChange={(e) => setVisible(e.target.checked)} />
            Mostrar a password
          </label>
          {!locked && (
            <p className="hint">
              Pelo menos {MIN_PASSWORD} caracteres. Guarda-a num sítio seguro: sem ela, o que está no GitHub não se recupera.
            </p>
          )}
          {problem && <p className="problem" role="alert">{problem}</p>}
          <button className="primary" disabled={connecting}>{connecting ? 'A ligar…' : 'Ligar'}</button>
        </form>
      )}

      {sync.repo && (
        <>
          {!locked && (
            <button className="secondary" disabled={sync.busy} onClick={() => void sync.now()}>Sincronizar agora</button>
          )}
          <button className="text quiet" onClick={() => void sync.disconnect()}>Desligar este dispositivo</button>
          <p className="hint">Ao desligar, a chave sai deste dispositivo. As tarefas ficam aqui e no GitHub.</p>
        </>
      )}
    </section>
  )
}
