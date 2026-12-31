import { seenColor } from './googleColors'
import { addDays, today, type Day } from './days'
import { addMonths, monthRange } from './month'

/**
 * Google Calendar, só para ler. A app fala diretamente com o Google, sem servidor pelo meio, e não carrega
 * código de terceiros: a página vai ao Google, a pessoa autoriza lá, e o Google devolve uma autorização de
 * cerca de uma hora. Essa autorização fica só na memória e perde-se ao fechar a app.
 */
const CLIENT = import.meta.env.VITE_GOOGLE_CLIENT ?? ''
export const calendarsAvailable = !!CLIENT

const SCOPES = [
  'https://www.googleapis.com/auth/calendar.calendarlist.readonly',
  'https://www.googleapis.com/auth/calendar.events.readonly',
]
const API = 'https://www.googleapis.com/calendar/v3'
const ASKED = 'besogood-google-pedido'
const ASK_LASTS = 15 * 60_000

export class CalendarError extends Error {
  constructor(message: string, readonly reason: 'auth' | 'offline' | 'other' = 'other') {
    super(message)
  }
}

export interface GoogleCalendar { id: string; name: string; role: string; primary: boolean; color: string }
/** O mínimo de um compromisso. `start` e `end` são um dia («2026-12-31»), se durar o dia todo, ou uma hora certa. */
export interface GoogleEvent {
  calendar: string; title: string; start: string; end: string
  /** Como vêm do Google, talvez com HTML: mostram-se só através de `readNotes`. */
  notes?: string
}

let access: { token: string; until: number } | null = null
export const hasAccess = () => !!access && Date.now() < access.until

const home = () => new URL('.', location.href.split(/[?#]/)[0]).href

/**
 * Sai da app para a página do Google. Volta com a resposta no endereço, que `takeAnswer` lê.
 * Mostra a escolha de conta, exceto ao renovar com uma conta que já funcionou. Se o último pedido ficou
 * sem resposta (a conta errada dá um erro que não volta à app), mostra-a também.
 */
export function askGoogle(account?: string, place?: unknown) {
  const state = crypto.randomUUID()
  const known = account && !localStorage.getItem(ASKED)
  localStorage.setItem(ASKED, JSON.stringify({ state, at: Date.now(), place }))
  location.assign(`https://accounts.google.com/o/oauth2/v2/auth?${new URLSearchParams({
    client_id: CLIENT, redirect_uri: home(), response_type: 'token', scope: SCOPES.join(' '), state,
    ...(known ? { login_hint: account } : { prompt: 'select_account' }),
  })}`)
}

/** `place` é o sítio da app onde se estava ao sair. */
export type Answer = { ok: true; place?: unknown } | { ok: false; error: string }

/** Lê a resposta do Google e tira-a logo do endereço, antes de a app se mostrar. */
export function takeAnswer(): Answer | null {
  const answer = new URLSearchParams(location.hash.slice(1))
  if (!answer.has('state') || !(answer.has('access_token') || answer.has('error'))) return null
  history.replaceState(null, '', home())
  let asked: { state?: string; at?: number; place?: unknown } = {}
  try {
    asked = JSON.parse(localStorage.getItem(ASKED) ?? '{}')
    localStorage.removeItem(ASKED)
  } catch {
    // Sem o pedido guardado, a resposta é recusada já a seguir.
  }
  // Só vale a resposta a um pedido feito há pouco por esta app, neste dispositivo.
  if (!asked.state || asked.state !== answer.get('state') || Date.now() - (asked.at ?? 0) > ASK_LASTS)
    return { ok: false, error: 'A resposta do Google não corresponde a um pedido desta app. Tenta outra vez.' }
  if (answer.has('error'))
    return {
      ok: false,
      error: answer.get('error') === 'access_denied'
        ? 'Não autorizaste o acesso aos calendários. Nada mudou.' : 'O Google não deu a autorização. Tenta outra vez.',
    }
  const granted = (answer.get('scope') ?? '').split(' ')
  if (!SCOPES.every((scope) => granted.includes(scope)))
    return { ok: false, error: 'Faltou marcar uma das duas permissões no Google. Tenta outra vez e marca as duas.' }
  access = { token: answer.get('access_token')!, until: Date.now() + (Number(answer.get('expires_in')) - 60) * 1000 }
  return { ok: true, place: asked.place }
}

/** Retira a autorização no Google, se ainda houver uma, e esquece-a. */
export async function dropAccess() {
  const token = access?.token
  access = null
  if (token)
    await fetch('https://oauth2.googleapis.com/revoke', { method: 'POST', mode: 'no-cors', body: new URLSearchParams({ token }) })
      .catch(() => {})
}

async function read<T>(path: string, query: [string, string][]): Promise<T[]> {
  const items: T[] = []
  let page = ''
  do {
    if (!hasAccess()) throw new CalendarError('A autorização do Google acabou.', 'auth')
    let response: Response
    try {
      response = await fetch(`${API}/${path}?${new URLSearchParams([...query, ...(page ? [['pageToken', page]] : [])])}`, {
        headers: { Authorization: `Bearer ${access!.token}` }, cache: 'no-store',
      })
    } catch {
      throw new CalendarError('Sem internet. Ficam os compromissos da última vez.', 'offline')
    }
    if (response.status === 401) {
      access = null
      throw new CalendarError('A autorização do Google acabou.', 'auth')
    }
    if (!response.ok) throw new CalendarError(`O Google respondeu com um erro (${response.status}).`)
    const body = await response.json() as { items?: T[]; nextPageToken?: string }
    items.push(...(body.items ?? []))
    page = body.nextPageToken ?? ''
  } while (page)
  return items
}

interface ListEntry { id: string; summary?: string; summaryOverride?: string; accessRole: string; primary?: boolean; backgroundColor?: string }

export async function readCalendars(): Promise<GoogleCalendar[]> {
  const list = await read<ListEntry>('users/me/calendarList', [
    ['maxResults', '250'], ['fields', 'items(id,summary,summaryOverride,accessRole,primary,backgroundColor),nextPageToken'],
  ])
  return list
    .map((c) => ({ id: c.id, name: c.summaryOverride ?? c.summary ?? c.id, role: c.accessRole, primary: !!c.primary, color: seenColor(c.backgroundColor) }))
    .sort((a, b) => Number(b.primary) - Number(a.primary))
}

/** O que se guarda: doze meses para trás e doze para a frente, em semanas inteiras. */
export function keptRange(now: Day = today()): { from: Day; to: Day } {
  return { from: monthRange(addMonths(now, -12)).from, to: monthRange(addMonths(now, 12)).to }
}

interface EventEntry {
  status?: string; summary?: string; description?: string
  start?: { date?: string; dateTime?: string }; end?: { date?: string; dateTime?: string }
  attendees?: { self?: boolean; responseStatus?: string }[]
}

/**
 * O que mudou num calendário desde `since`, resumido numa linha: se o resumo for o mesmo da última vez, não há nada
 * de novo e não vale a pena voltar a ler tudo. Conta também os apagados. (O `syncToken` do Google não serve aqui: não
 * aceita os limites de datas, e era preciso ler a vida inteira de cada calendário.)
 */
export async function readChanges(calendar: GoogleCalendar, since: number): Promise<string> {
  const list = await read<{ id: string; updated?: string; status?: string }>(`calendars/${encodeURIComponent(calendar.id)}/events`, [
    ['updatedMin', new Date(since).toISOString()], ['maxResults', '250'], ['maxAttendees', '1'],
    ['fields', 'items(id,updated,status),nextPageToken'],
  ])
  return list.map((e) => `${e.id} ${e.updated} ${e.status}`).sort().join('\n')
}

export async function readEvents(calendar: GoogleCalendar, { from, to }: { from: Day; to: Day }): Promise<GoogleEvent[]> {
  const list = await read<EventEntry>(`calendars/${encodeURIComponent(calendar.id)}/events`, [
    ['singleEvents', 'true'], ['orderBy', 'startTime'], ['maxResults', '2500'],
    ['timeMin', new Date(`${from}T00:00`).toISOString()], ['timeMax', new Date(`${addDays(to, 1)}T00:00`).toISOString()],
    // O local de trabalho («Casa», «Escritório») não é um compromisso.
    ...['default', 'focusTime', 'outOfOffice', 'fromGmail', 'birthday'].map((type): [string, string] => ['eventTypes', type]),
    // Dos convidados, só se pergunta se a própria pessoa recusou. Os nomes e os links das reuniões nem chegam a ser pedidos.
    ['maxAttendees', '1'],
    ['fields', 'items(status,summary,description,start(date,dateTime),end(date,dateTime),attendees(self,responseStatus)),nextPageToken'],
  ])
  const mine = calendar.role === 'owner' || calendar.role === 'writer'
  return list.flatMap((e) => {
    const start = e.start?.date ?? e.start?.dateTime
    const end = e.end?.date ?? e.end?.dateTime
    const declined = e.attendees?.some((a) => a.self && a.responseStatus === 'declined')
    if (!start || !end || e.status === 'cancelled' || declined) return []
    return [{ calendar: calendar.id, title: e.summary?.trim() || (mine ? 'Sem título' : 'Ocupado'), start, end, ...(e.description?.trim() && { notes: e.description }) }]
  })
}
