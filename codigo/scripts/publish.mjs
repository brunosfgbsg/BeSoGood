// Copia a app compilada para a raiz do repositório, de onde o GitHub Pages a serve, e cria o zip da versão.
import { execFileSync } from 'node:child_process'
import { cpSync, mkdirSync, readFileSync, readdirSync, rmSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../../', import.meta.url))
const { version } = JSON.parse(readFileSync('package.json', 'utf8'))

// Os ficheiros compilados mudam de nome em cada versão: saem os antigos antes de entrarem os novos.
rmSync(`${root}assets`, { recursive: true, force: true })
for (const file of readdirSync(root)) if (/^workbox-\w+\.js$/.test(file)) rmSync(root + file)
cpSync('dist', root, { recursive: true })

const zip = `${root}releases/BeSoGood-v${version}.zip`
mkdirSync(`${root}releases`, { recursive: true })
rmSync(zip, { force: true })
const files = execFileSync('git', ['ls-files', '-co', '--exclude-standard'], { cwd: root, encoding: 'utf8' })
execFileSync('zip', ['-q', zip, '-@'], { cwd: root, input: files })
console.log(zip)
