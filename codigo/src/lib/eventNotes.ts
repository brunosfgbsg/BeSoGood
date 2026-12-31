/** Um bocado das notas de um compromisso. Com `href`, é um link. */
export interface NotePart { text: string; href?: string }

const BLOCKS = new Set(['P', 'DIV', 'UL', 'OL', 'LI', 'TABLE', 'TR', 'BLOCKQUOTE', 'PRE', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6'])
const SKIPPED = new Set(['SCRIPT', 'STYLE', 'TEMPLATE', 'NOSCRIPT', 'IFRAME', 'OBJECT', 'TITLE', 'TEXTAREA', 'SVG'])

/** Só endereços da web e de email: nada que possa correr código. */
function safeLink(href: string | null): string | undefined {
  try {
    const url = new URL(href ?? '')
    return ['https:', 'http:', 'mailto:'].includes(url.protocol) ? url.href : undefined
  } catch {
    return undefined
  }
}

/** Os endereços escritos por extenso também passam a links. */
function withLinks(text: string): NotePart[] {
  return text.split(/(https?:\/\/[^\s<>"']*[^\s<>"'.,;:!?)\]])/).map((piece, i) => {
    const href = i % 2 ? safeLink(piece) : undefined
    return href ? { text: piece, href } : { text: piece }
  })
}

/**
 * As notas do Google podem trazer HTML escrito por outras pessoas. Aqui só se lê o texto e os links: o HTML é
 * interpretado num documento à parte, onde nada corre nem se carrega, e nunca entra na página.
 */
export function readNotes(html: string): NotePart[] {
  const parts: NotePart[] = []
  const add = (part: NotePart) => {
    const last = parts.at(-1)
    if (last && !last.href && !part.href) last.text += part.text
    else parts.push({ ...part })
  }
  const newLine = () => {
    if (parts.length && !parts.at(-1)!.text.endsWith('\n')) add({ text: '\n' })
  }
  const walk = (node: Node) => {
    if (node.nodeType === Node.TEXT_NODE) withLinks(node.nodeValue ?? '').forEach((part) => part.text && add(part))
    if (!(node instanceof Element) || SKIPPED.has(node.tagName.toUpperCase())) return
    if (node.tagName === 'BR') return add({ text: '\n' })
    const href = node.tagName === 'A' ? safeLink(node.getAttribute('href')) : undefined
    if (href) {
      const text = node.textContent?.trim()
      return add({ text: text || href, href })
    }
    const block = BLOCKS.has(node.tagName)
    if (block) newLine()
    if (node.tagName === 'LI') add({ text: '• ' })
    node.childNodes.forEach(walk)
    if (block) newLine()
  }
  new DOMParser().parseFromString(html, 'text/html').body.childNodes.forEach(walk)

  for (const part of parts) if (!part.href) part.text = part.text.replace(/\u00a0/g, ' ').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n')
  if (parts.length && !parts[0].href) parts[0].text = parts[0].text.trimStart()
  if (parts.length && !parts.at(-1)!.href) parts.at(-1)!.text = parts.at(-1)!.text.trimEnd()
  return parts.filter((part) => part.text)
}
