/** Versão desta app, tirada de package.json quando é compilada. */
export const VERSION = `v${__APP_VERSION__}`

const base = import.meta.env.BASE_URL

const registration: Promise<ServiceWorkerRegistration | null> =
  import.meta.env.PROD && 'serviceWorker' in navigator
    ? navigator.serviceWorker.register(`${base}sw.js`, { updateViaCache: 'none' }).catch(() => null)
    : Promise.resolve(null)

// Uma versão nova já ficou ativa por trás desta página, que ainda corre a antiga: falta só reiniciar.
let replaced = false
void registration.then((reg) => {
  reg?.addEventListener('updatefound', () => {
    const worker = reg.installing
    // Sem versão ativa, é a primeira instalação e não uma atualização.
    if (!worker || !reg.active) return
    worker.addEventListener('statechange', () => {
      if (worker.state === 'activated') replaced = true
    })
  })
})

const RESTARTED = 'besogood-reiniciou-para'

/** Reinicia para a versão publicada, mas só uma vez por versão, para nunca ficar a reiniciar sem sair do sítio. */
function restartOnce(published: string): boolean {
  try {
    if (sessionStorage.getItem(RESTARTED) === published) return false
    sessionStorage.setItem(RESTARTED, published)
  } catch {
    return false
  }
  location.reload()
  return true
}

/** Chama `onReady` quando uma versão nova já está descarregada e pronta a entrar. */
export function watchForUpdates(onReady: () => void) {
  void registration.then((reg) => {
    if (!reg) return
    const watch = (worker: ServiceWorker | null) => {
      if (!worker) return
      const check = () => {
        // Sem versão ativa, é a primeira instalação e não uma atualização.
        if (worker.state === 'installed' && reg.active) onReady()
      }
      check()
      worker.addEventListener('statechange', check)
    }
    watch(reg.waiting ?? reg.installing)
    reg.addEventListener('updatefound', () => watch(reg.installing))

    // No iPhone, a app pode ficar aberta dias seguidos: procura também ao voltar a ela.
    const look = () => {
      if (document.visibilityState === 'visible') reg.update().catch(() => {})
    }
    look()
    document.addEventListener('visibilitychange', look)
  })
}

function reached(worker: ServiceWorker, states: ServiceWorkerState[], ms: number): Promise<void> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('demorou demasiado')), ms)
    const check = () => {
      if (!states.includes(worker.state) && worker.state !== 'redundant') return
      clearTimeout(timer)
      if (worker.state === 'redundant') reject(new Error('a instalação falhou'))
      else resolve()
    }
    check()
    worker.addEventListener('statechange', check)
  })
}

/**
 * Procura uma versão nova e instala-a. Se instalar, a app reinicia.
 * Se não houver nada para instalar, devolve a versão que está publicada.
 */
export async function installLatest(onInstall: () => void = () => {}): Promise<string> {
  const reg = await registration
  if (!reg) throw new Error('sem service worker')
  let published = ''
  try {
    const response = await fetch(`${base}version.json`, { cache: 'no-store' })
    if (!response.ok) throw new Error(`version.json: ${response.status}`)
    published = `v${(await response.json()).version}`
    await reg.update()
  } catch (error) {
    // Sem internet ainda se pode instalar uma versão já descarregada.
    if (!reg.waiting) throw error
  }
  const worker = reg.installing ?? reg.waiting
  if (!worker) {
    if (replaced) location.reload()
    else if (published === VERSION || !restartOnce(published)) return published
    return new Promise(() => {})
  }
  onInstall()
  await reached(worker, ['installed', 'activating', 'activated'], 60_000)
  worker.postMessage({ type: 'SKIP_WAITING' })
  await reached(worker, ['activated'], 10_000)
  location.reload()
  return new Promise(() => {})
}
