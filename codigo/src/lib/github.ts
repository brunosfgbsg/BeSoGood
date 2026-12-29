// Leitura e escrita do ficheiro encriptado num repositório privado do GitHub.
import { parse, serialize } from './backup'
import { mergeTasks, sameTasks, type Task } from './tasks'
import { deriveKey, isSealed, newLock, seal, unseal, type Lock, type Sealed } from './vault'

const API = 'https://api.github.com'
const FILE = 'tarefas.json'

export interface Access { repo: string; token: string }
export interface Connection extends Access, Lock { key: CryptoKey }

export class SyncError extends Error {
  constructor(message: string, readonly reason: 'offline' | 'password' | 'other' = 'other') {
    super(message)
  }
}

async function call(
  { repo, token }: Access, path: string,
  { accept = 'application/vnd.github+json', etag, ...options }: RequestInit & { accept?: string; etag?: string } = {},
): Promise<Response> {
  let response: Response
  try {
    response = await fetch(`${API}/repos/${repo}${path}`, {
      ...options,
      cache: 'no-store',
      headers: {
        Accept: accept,
        Authorization: `Bearer ${token}`,
        'X-GitHub-Api-Version': '2022-11-28',
        ...(etag && { 'If-None-Match': etag }),
      },
    })
  } catch {
    throw new SyncError('Sem ligação ao GitHub.', 'offline')
  }
  const { status, headers } = response
  if (status === 401) throw new SyncError('A chave de acesso não é válida ou caducou. Desliga e volta a ligar com uma nova.')
  if (status === 429 || (status === 403 && (headers.get('x-ratelimit-remaining') === '0' || headers.has('retry-after'))))
    throw new SyncError('O GitHub pediu uma pausa. A app tenta outra vez mais tarde.')
  if (status === 403) throw new SyncError('A chave de acesso não deixa guardar. Precisa de «Contents: Read and write».')
  if (status >= 500) throw new SyncError('O GitHub está com problemas. A app tenta outra vez mais tarde.')
  return response
}

/** O repositório tem de existir e ser privado antes de lá guardar alguma coisa. */
async function checkRepo(access: Access) {
  const response = await call(access, '')
  if (!response.ok)
    throw new SyncError('Não encontro esse repositório. Confirma o nome e se a chave lhe dá acesso.')
  if ((await response.json()).private !== true)
    throw new SyncError('Esse repositório é público. Usa um privado para as tuas tarefas.')
}

interface RemoteFile { sha: string; sealed: Sealed }

// A última resposta, para o GitHub só reenviar o ficheiro quando ele muda.
let last: (Access & { etag: string; file: RemoteFile }) | null = null

async function readFile(access: Access): Promise<RemoteFile | null> {
  const known = last?.repo === access.repo && last.token === access.token ? last : null
  const response = await call(access, `/contents/${FILE}`, { etag: known?.etag })
  if (response.status === 304 && known) return known.file
  last = null
  if (response.status === 404) {
    // Tanto pode ser «ainda não há ficheiro» como «perdeste o acesso».
    await checkRepo(access)
    return null
  }
  if (!response.ok) throw new SyncError(`O GitHub respondeu com o erro ${response.status}.`)
  const info = await response.json()
  let sealed: unknown = null
  try {
    // Acima de 1 MB o conteúdo vem à parte. Se mudar entre os dois pedidos, a gravação
    // é recusada por o sha já não ser o atual, e volta-se a ler.
    const text = info.encoding === 'base64' && info.content
      ? atob(info.content.replace(/\s/g, ''))
      : await (await call(access, `/contents/${FILE}`, { accept: 'application/vnd.github.raw+json' })).text()
    sealed = JSON.parse(text)
  } catch (error) {
    if (error instanceof SyncError) throw error
  }
  if (!isSealed(sealed)) throw new SyncError('O ficheiro no GitHub não é da BeSoGood. Não lhe mexi.')
  if (sealed.version > 1) throw new SyncError('Há dispositivos com uma versão mais recente. Atualiza a app neste.')
  const file = { sha: info.sha as string, sealed }
  const etag = response.headers.get('etag')
  if (etag) last = { ...access, etag, file }
  return file
}

async function openTasks(key: CryptoKey, sealed: Sealed): Promise<Task[]> {
  let text: string
  try {
    text = await unseal(key, FILE, sealed)
  } catch {
    throw new SyncError('A password não é a mesma dos outros dispositivos.', 'password')
  }
  try {
    return parse(text)
  } catch {
    throw new SyncError('Não consigo ler as tarefas do GitHub. Atualiza a app neste dispositivo. Não lhes mexi.')
  }
}

/** Abre o repositório com esta password, ou prepara-o se ainda não tiver tarefas. */
export async function connect(access: Access, password: string): Promise<Connection> {
  await checkRepo(access)
  const file = await readFile(access)
  const { salt, iterations } = file?.sealed ?? newLock()
  const key = await deriveKey(password, { salt, iterations })
  if (file) await openTasks(key, file.sealed)
  return { ...access, salt, iterations, key }
}

/**
 * Junta as tarefas do dispositivo com as do GitHub, nos dois sentidos.
 * `getLocal` é lido só depois da resposta da rede, para apanhar o que mudou entretanto.
 */
export async function syncOnce(
  connection: Connection,
  getLocal: () => Promise<Task[]>,
  receive: (changed: Task[]) => Promise<boolean>,
): Promise<void> {
  for (let attempt = 0; attempt < 4; attempt++) {
    const file = await readFile(connection)
    if (file && file.sealed.salt !== connection.salt)
      throw new SyncError('A password deste dispositivo já não serve. Escreve-a outra vez.', 'password')
    const remote = file ? await openTasks(connection.key, file.sealed) : []
    const { tasks, changed } = mergeTasks(await getLocal(), remote)
    if (changed.length > 0 && !(await receive(changed)))
      throw new SyncError('Não foi possível guardar neste dispositivo.')
    if (file && sameTasks(tasks, remote)) return

    const sealed = await seal(connection.key, connection, FILE, serialize(tasks))
    const response = await call(connection, `/contents/${FILE}`, {
      method: 'PUT',
      body: JSON.stringify({
        message: 'Sincronizar', content: btoa(JSON.stringify(sealed)), ...(file && { sha: file.sha }),
      }),
    })
    if (response.ok) return
    // 409 ou 422: outro dispositivo gravou primeiro. Lê outra vez e junta.
    if (response.status !== 409 && response.status !== 422)
      throw new SyncError(`Não foi possível guardar no GitHub (erro ${response.status}).`)
  }
  throw new SyncError('Outro dispositivo está a guardar ao mesmo tempo. A app tenta outra vez mais tarde.')
}
