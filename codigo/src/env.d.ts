/// <reference types="vite/client" />
declare const __APP_VERSION__: string
interface ImportMetaEnv {
  /** Identificação da app no Google. É pública; sem ela, os calendários não aparecem. */
  readonly VITE_GOOGLE_CLIENT?: string
}
