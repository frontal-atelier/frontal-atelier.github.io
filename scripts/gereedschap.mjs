import { spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

export const wortel = resolve(dirname(fileURLToPath(import.meta.url)), '..')
export const stop = (t) => {
  console.error(`\n  ${t}\n`)
  process.exit(1)
}
export function draai(programma, args, hulp) {
  const r = spawnSync(programma, args, { stdio: 'inherit' })
  if (r.error?.code === 'ENOENT') stop(hulp)
  if (r.status) stop(`${programma} stopte met een fout (${r.status}).`)
}
export function ruimteMap(id) {
  const map = resolve(wortel, 'content/ruimtes', id)
  if (!/^[\w-]+$/.test(id) || !existsSync(map)) stop(`Er is geen map content/ruimtes/${id}`)
  return map
}
