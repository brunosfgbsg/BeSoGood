// Sobe a versão em package.json e package-lock.json: 0.0.9 → 0.1.0, 0.9.9 → 1.0.0.
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

export function nextVersion(version) {
  let [major, minor, patch] = version.split('.').map(Number)
  if (++patch > 9) { patch = 0; minor++ }
  if (minor > 9) { minor = 0; major++ }
  return `${major}.${minor}.${patch}`
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const read = (file) => JSON.parse(readFileSync(new URL(`../${file}`, import.meta.url), 'utf8'))
  const write = (file, data) =>
    writeFileSync(new URL(`../${file}`, import.meta.url), JSON.stringify(data, null, 2) + '\n')
  const manifest = read('package.json')
  const lock = read('package-lock.json')
  const next = nextVersion(manifest.version)
  manifest.version = lock.version = lock.packages[''].version = next
  write('package.json', manifest)
  write('package-lock.json', lock)
  console.log(`v${next}`)
}
