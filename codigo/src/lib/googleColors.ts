/**
 * A API do Google dá sempre a cor da paleta antiga, mas o Google Calendar mostra a da nova: o azul «Peacock» vem
 * como #9fe1e7 e vê-se #039be5. A API não diz a correspondência; esta tabela é a que se conhece, das 24 cores.
 * https://google-calendar-simple-api.readthedocs.io/en/latest/colors.html
 */
const SEEN: Record<string, string> = {
  '#ac725e': '#795548', '#d06b64': '#e67c73', '#f83a22': '#d50000', '#fa573c': '#f4511e', '#ff7537': '#ef6c00', '#ffad46': '#f09300',
  '#42d692': '#009688', '#16a765': '#0b8043', '#7bd148': '#7cb342', '#b3dc6c': '#c0ca33', '#fbe983': '#e4c441', '#fad165': '#f6bf26',
  '#92e1c0': '#33b679', '#9fe1e7': '#039be5', '#9fc6e7': '#4285f4', '#4986e7': '#3f51b5', '#9a9cff': '#7986cb', '#b99aff': '#b39ddb',
  '#c2c2c2': '#616161', '#cabdbf': '#a79b8e', '#cca6ac': '#ad1457', '#f691b2': '#d81b60', '#cd74e6': '#8e24aa', '#a47ae2': '#9e69af',
}
const UNKNOWN = '#616161'

/** A cor que se vê no Google Calendar. As personalizadas não estão na tabela e ficam como vêm. */
export function seenColor(fromApi: string | undefined): string {
  const color = fromApi?.toLowerCase() ?? ''
  return SEEN[color] ?? (/^#[0-9a-f]{6}$/.test(color) ? color : UNKNOWN)
}

const light = (color: string) => [1, 3, 5].map((i) => {
  const c = parseInt(color.slice(i, i + 2), 16) / 255
  return c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4
}).reduce((sum, c, i) => sum + c * [.2126, .7152, .0722][i], 0)

/** Letra branca ou preta, a que tiver mais contraste com a cor. */
export const inkOn = (color: string) => (light(color) > .179 ? '#111' : '#fff')
