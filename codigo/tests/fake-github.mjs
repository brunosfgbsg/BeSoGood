// Imita as partes da API do GitHub que a app usa: sha obrigatório, 304, 409, 422 e chaves com permissões.
import { createHash } from 'node:crypto'

export class FakeGitHub {
  constructor({ repo = 'eu/cofre', isPrivate = true, tokens = { boa: 'write' } } = {}) {
    Object.assign(this, { repo, isPrivate, tokens, file: null, puts: 0, onRead: null, big: false })
  }

  get stored() { return this.file && JSON.parse(this.file) }

  async handle(method, url, headers, body) {
    const get = (name) => headers[name] ?? headers[name.toLowerCase()]
    const reply = (status, data = {}, extra = {}) => ({
      status, body: status === 304 ? '' : typeof data === 'string' ? data : JSON.stringify(data),
      headers: { 'access-control-allow-origin': '*', 'access-control-expose-headers': 'ETag, X-RateLimit-Remaining, Retry-After', ...extra },
    })
    if (method === 'OPTIONS')
      return reply(204, '', { 'access-control-allow-methods': 'GET, PUT', 'access-control-allow-headers': 'authorization, accept, if-none-match, x-github-api-version, content-type' })
    const permission = this.tokens[(get('Authorization') ?? '').replace('Bearer ', '')]
    if (!permission) return reply(401)
    const path = new URL(url).pathname
    if (!path.startsWith(`/repos/${this.repo}`)) return reply(404)
    if (path === `/repos/${this.repo}`) return reply(200, { private: this.isPrivate })
    const sha = this.file && createHash('sha1').update(this.file).digest('hex')
    if (method === 'GET') {
      if (!this.file) return reply(404)
      const text = this.file
      const answer = get('If-None-Match') === `"${sha}"` ? reply(304) : get('Accept').includes('raw') ? reply(200, text)
        : reply(200, this.big ? { sha, content: '', encoding: 'none' }
          : { sha, encoding: 'base64', content: Buffer.from(text).toString('base64').replace(/.{60}/g, '$&\n') }, { etag: `"${sha}"` })
      const hook = this.onRead
      this.onRead = null
      await hook?.()
      return answer
    }
    if (permission !== 'write') return reply(403)
    const sent = JSON.parse(body)
    if (this.file && !sent.sha) return reply(422)
    if (this.file && sent.sha !== sha) return reply(409)
    this.file = Buffer.from(sent.content, 'base64').toString()
    this.puts++
    return reply(200, {})
  }
}
