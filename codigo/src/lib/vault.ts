// O mesmo esquema da Some Calculations: a password dá uma chave AES-GCM (PBKDF2, SHA-256)
// que fica no dispositivo e nunca vai para o GitHub.
const FORMAT = 'besogood'
const ITERATIONS = 600_000

export interface Lock { salt: string; iterations: number }
export interface Sealed extends Lock { format: typeof FORMAT; version: number; data: string }

const utf8 = new TextEncoder()

export function toBase64(bytes: Uint8Array): string {
  let text = ''
  for (let i = 0; i < bytes.length; i += 32768) text += String.fromCharCode(...bytes.subarray(i, i + 32768))
  return btoa(text)
}
export const fromBase64 = (text: string) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0))

export const newLock = (): Lock => ({
  salt: toBase64(crypto.getRandomValues(new Uint8Array(16))),
  iterations: ITERATIONS,
})

/** A chave não é exportável: nem a própria app a consegue ler depois de criada. */
export async function deriveKey(password: string, { salt, iterations }: Lock): Promise<CryptoKey> {
  const base = await crypto.subtle.importKey(
    'raw', utf8.encode(password.normalize('NFKC').trim()), 'PBKDF2', false, ['deriveKey'],
  )
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt: fromBase64(salt), iterations },
    base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'],
  )
}

// O nome vai autenticado com o conteúdo, para um ficheiro não poder passar por outro.
export async function seal(key: CryptoKey, lock: Lock, name: string, text: string): Promise<Sealed> {
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const secret = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv, additionalData: utf8.encode(name) }, key, utf8.encode(text),
  )
  const bytes = new Uint8Array(12 + secret.byteLength)
  bytes.set(iv)
  bytes.set(new Uint8Array(secret), 12)
  return { format: FORMAT, version: 1, salt: lock.salt, iterations: lock.iterations, data: toBase64(bytes) }
}

export async function unseal(key: CryptoKey, name: string, sealed: Sealed): Promise<string> {
  const bytes = fromBase64(sealed.data)
  const text = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: bytes.subarray(0, 12), additionalData: utf8.encode(name) }, key, bytes.subarray(12),
  )
  return new TextDecoder().decode(text)
}

export function isSealed(value: unknown): value is Sealed {
  const s = value as Sealed | null
  return s?.format === FORMAT && Number.isInteger(s.version) && typeof s.salt === 'string' &&
    Number.isInteger(s.iterations) && typeof s.data === 'string'
}
