export class FakeGitHub {
  constructor(options?: { repo?: string; isPrivate?: boolean; tokens?: Record<string, 'read' | 'write'> })
  repo: string
  isPrivate: boolean
  tokens: Record<string, 'read' | 'write'>
  file: string | null
  puts: number
  big: boolean
  onRead: (() => unknown) | null
  readonly stored: Record<string, unknown> | null
  handle(method: string, url: string, headers: Record<string, string>, body?: string):
    Promise<{ status: number; body: string; headers: Record<string, string> }>
}
