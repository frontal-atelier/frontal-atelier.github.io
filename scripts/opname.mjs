// Van walkthrough-video naar pointcloud in één keer, via Postshot.
//
//   npm run opname -- "D:/opnames/laurens.mov" laurens
//
// Trainen duurt lang (reken op een half uur tot enkele uren, naargelang je
// videokaart). Het Postshot-project en de .ply blijven bewaard in scans/, een map
// die niet naar GitHub gaat. Opties na de ruimte gaan door naar `npm run scan`.
//   --proef      snelle ruwe test om te zien of de opname bruikbaar is
import { existsSync, mkdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { draai, ruimteMap, stop, wortel } from './gereedschap.mjs'

const args = process.argv.slice(2)
const proef = args.includes('--proef')
const [bron, ruimte, ...rest] = args.filter((a) => a !== '--proef')
if (!bron || !ruimte) stop('Gebruik: npm run opname -- <video of map met foto\'s> <ruimte>')
if (!existsSync(bron)) stop(`Niet gevonden: ${bron}`)
ruimteMap(ruimte)
const cli = [process.env.POSTSHOT_CLI, 'C:/Program Files/Jawset Postshot/bin/postshot-cli.exe'].find((p) => p && existsSync(p))
if (!cli) stop('Postshot niet gevonden. Installeer het van jawset.com, of zet POSTSHOT_CLI op het pad van postshot-cli.exe')
const map = join(wortel, 'scans')
mkdirSync(map, { recursive: true })
const begin = Date.now()
const ply = join(map, `${ruimte}${proef ? '-proef' : ''}.ply`)
draai(cli, ['train', '-i', bron, '--image-select', 'best', ...(proef ? ['--num-train-images', '60', '--max-image-size', '960', '--pose-quality', '1', '-s', '3', '--max-num-splats', '400'] : ['--max-num-splats', '2500']), '--max-sh-degree', '1', '-o', ply.replace(/ply$/, 'psht'), '--export-splat', ply], 'Postshot start niet.')
if (!existsSync(ply) || statSync(ply).mtimeMs < begin) stop('Postshot maakte geen scan. Meld je eerst aan: open Postshot één keer en log in met je Jawset-account (exporteren vraagt een licentie).')
draai(process.execPath, [join(wortel, 'scripts/scan.mjs'), ply, ruimte, ...rest], 'Node start niet.')
