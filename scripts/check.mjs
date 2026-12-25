// Controleert alle inhoud. Draait ook automatisch op GitHub bij elke bijdrage.
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { leesInhoud } from './inhoud.mjs'

const { ruimtes, fouten, tips } = leesInhoud(resolve(dirname(fileURLToPath(import.meta.url)), '..'))
for (const r of Object.values(ruimtes)) console.log(`  ${r.naam.padEnd(14)} ${String(r.werk.length).padStart(3)} stuks   ${r.schets ? 'schets' : 'scan'}`)
for (const t of tips) console.log(`\n  Tip: ${t}`)
for (const f of fouten) console.error(`\n  Fout: ${f}`)
if (fouten.length) process.exit(1)
console.log('\n  Alles in orde.')
