// Maakt de gevel van het gebouw als pointcloud: content/gevel.bin
//
//   npm run gevel
//
// De tekening komt uit een foto (scripts/gevel/gevel.jpg, zwart-wit). Het reliëf
// staat hieronder: ramen liggen dieper, balkons, consoles en kroonlijst steken uit.
// Alle maten in de lijsten zijn pixels in die foto.
import { execFileSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { schrijfWolk, maakToeval, trapVan } from './wolk.mjs'

const hier = dirname(fileURLToPath(import.meta.url))
const wortel = resolve(hier, '..')
const FB = 560
const FH = 1500

const bron = join(hier, 'gevel/gevel.jpg') // staat niet in de repo
if (!existsSync(bron)) {
  console.error('Leg eerst de gevelfoto in scripts/gevel/gevel.jpg (560 x 1500 pixels). De bestaande gevel blijft staan.')
  process.exit(1)
}
const foto = execFileSync('ffmpeg', ['-v', 'error', '-i', bron, '-f', 'rawvideo', '-pix_fmt', 'gray', '-'], { maxBuffer: 1 << 24 })

export const BREED = 6.8 // gevelbreedte in meter
export const HOOG = 18 // straat tot kroonlijst
const V0 = 95 // bovenkant kroonlijst in de foto
const V1 = 1465 // stoep
const r = maakToeval(11)
const klem = (v, a, b) => Math.max(a, Math.min(b, v))
const glad = (a, b, v) => {
  const t = klem((v - a) / (b - a), 0, 1)
  return t * t * (3 - 2 * t)
}
// de foto loopt onderaan iets breder uit
const links = 40
const rechts = (v) => 502 + ((v - V0) / (V1 - V0)) * 38
const naarU = (x, v) => links + (x / BREED + 0.5) * (rechts(v) - links)
const naarV = (y) => V1 - (y / HOOG) * (V1 - V0)
const licht = (u, v) => {
  const a = klem(Math.floor(u), 0, FB - 2)
  const b = klem(Math.floor(v), 0, FH - 2)
  const [p, q] = [u - a, v - b]
  const f = (i, j) => foto[(b + j) * FB + a + i] / 255
  return (f(0, 0) * (1 - p) + f(1, 0) * p) * (1 - q) + (f(0, 1) * (1 - p) + f(1, 1) * p) * q
}

// per verdiep: ramen [van, tot], bovenkant raam, bovenkant band, onderkant band, consoles
const RIJEN = [
  { ramen: [[85, 170], [227, 311], [363, 456]], top: 236, band: 294, vloer: 400, cons: [] },
  { ramen: [[82, 170], [227, 313], [370, 453]], top: 441, band: 542, vloer: 638, cons: [[48, 73], [190, 216], [332, 359], [471, 494]] },
  { ramen: [[83, 170], [230, 320], [377, 463]], top: 700, band: 813, vloer: 908, cons: [[47, 73], [190, 216], [338, 365], [478, 506]] },
  { ramen: [[85, 175], [237, 327], [387, 475]], top: 976, band: 1101, vloer: 1200, cons: [[47, 73], [197, 223], [346, 373], [492, 519]] },
]

/** Diepte (naar de straat toe) en helderheid van de gevel op pixel u, v. */
function gevel(u, v) {
  let z = 0
  let l = licht(u, v)
  if (v < 205) {
    // kroonlijst: boven ver naar voren, met blokjes eronder
    z = v < 118 ? 0.62 : 0.62 - glad(118, 205, v) * 0.55
    const blok = ((u - 58) % 38 + 38) % 38
    if (v > 120 && v < 150 && blok < 22) z += 0.12
    return [z, l]
  }
  if (v >= 1200) {
    // winkelpui: opschrift, zonnescherm, ramen en rechts de voordeur
    if (v < 1246) z = 0.16
    else if (v < 1260) z = 0.55
    else if (v < 1284) z = 0.34
    else {
      const post = [[38, 64], [193, 200], [291, 297], [412, 442], [508, 540]].some(([a, b]) => u > a && u < b)
      const deur = u >= 442 && u <= 508
      z = post ? 0.08 : deur ? -0.3 : -0.12
      if (v > 1366 && v < 1378 && !deur) z = 0.02
    }
    return [z, l]
  }
  for (const rij of RIJEN) {
    if (v > rij.vloer || v < rij.top - 34) continue
    const inBand = v > rij.band - 3
    if (inBand) l = 0.74 + 0.05 * Math.sin(v * 0.7) // achter de zwarte banden zit gewoon muur
    for (const [a, b] of rij.ramen) {
      const m = (a + b) / 2
      const s = (u - m) / ((b - a) / 2) // -1..1 over het raam
      const boog = rij.top + 9 * s * s
      if (Math.abs(s) <= 1 && v > boog) {
        const stijl = Math.abs(s) > 0.9 || Math.abs(s) < 0.05 || Math.abs(v - rij.top - 62) < 3
        z = stijl ? -0.2 : -0.27
        if (inBand) l = stijl ? 0.42 : 0.1 + 0.1 * glad(-0.8, 0.8, Math.sin(u * 0.31) + s)
      } else if (Math.abs(s) < 1.22 && v > boog - 13) {
        z = 0.07
        if (inBand) l = 0.6
      }
    }
    return [z, l]
  }
  return [z, l]
}

const xyz = []
const rgb = []
const trap = []
const punt = (x, y, z, l, t = r() < 0.0625 ? 0 : r() < 0.2 ? 1 : 2) => {
  l *= 1 - 0.45 * glad(10.4, 12.5, y) // het atelier zit op één en twee: daarboven dooft het licht
  xyz.push(x, y, z)
  rgb.push(l, l, l)
  trap.push(t)
}
const STAP = 0.021 // afstand tussen de scanlijnen

// 1. het vlak zelf, lijn per lijn, met de dagkanten waar de diepte springt
for (let y = STAP / 2; y < HOOG; y += STAP) {
  const v = naarV(y)
  let vorig = null
  for (let x = -BREED / 2; x <= BREED / 2; x += STAP) {
    const [z, l] = gevel(naarU(x, v), v)
    if (vorig !== null && Math.abs(z - vorig) > 0.05) for (let q = Math.min(z, vorig); q < Math.max(z, vorig); q += STAP) punt(x, y, q, 0.6)
    vorig = z
    // donker = ijl: glas en schaduw laten je binnenkijken
    if (r() < 0.1 + 1.25 * l) punt(x, y, z, Math.pow(l, 1.15), trapVan(Math.round((x + BREED / 2) / STAP), Math.round(y / STAP - 0.5)))
  }
}
// boven- en onderkanten van alles wat uitsteekt
for (let x = -BREED / 2; x <= BREED / 2; x += STAP) {
  let vorig = null
  for (let y = STAP / 2; y < HOOG; y += STAP) {
    const v = naarV(y)
    const [z] = gevel(naarU(x, v), v)
    if (vorig !== null && Math.abs(z - vorig) > 0.09) for (let q = Math.min(z, vorig); q < Math.max(z, vorig); q += STAP) punt(x, y, q, 0.75)
    vorig = z
  }
}

// 2. balkons: plaat, consoles en smeedijzeren balustrade
const yVan = (v) => ((V1 - v) / (V1 - V0)) * HOOG
const xVan = (u, v) => ((u - links) / (rechts(v) - links) - 0.5) * BREED
for (const rij of RIJEN) {
  const y0 = yVan(rij.vloer)
  const uit = rij.cons.length || rij === RIJEN[0] ? 0.72 : 0.5
  for (let x = -BREED / 2; x <= BREED / 2; x += STAP) {
    for (let y = y0 - 0.13; y < y0; y += STAP) punt(x, y, uit, 0.9)
    for (let z = 0; z < uit; z += STAP * 1.4) {
      punt(x, y0, z, 0.5)
      punt(x, y0 - 0.13, z, 0.35)
    }
  }
  const h = 0.95
  // regels
  for (let x = -BREED / 2 + 0.05; x <= BREED / 2 - 0.05; x += STAP * 0.55)
    for (const [dy, w] of [[h, 1], [h - 0.035, 0.8], [h - 0.17, 0.7], [0.08, 0.8], [0.22, 0.6]]) punt(x, y0 + dy, uit - 0.05, w)
  // spijlen met een buik, en krullen ertussen
  const n = 44
  for (let i = 0; i <= n; i++) {
    const x = (i / n - 0.5) * (BREED - 0.12)
    for (let y = 0.08; y < h - 0.17; y += STAP * 0.6) {
      const t = (y - 0.08) / (h - 0.25)
      const buik = 0.012 + 0.032 * Math.exp(-(((t - 0.35) / 0.16) ** 2)) + 0.018 * Math.exp(-(((t - 0.8) / 0.07) ** 2))
      punt(x - buik, y0 + y, uit - 0.05, 0.75)
      punt(x + buik, y0 + y, uit - 0.05, 0.75)
    }
    if (i < n) for (let a = 0; a < 6.28; a += 0.32) punt(x + (BREED - 0.12) / n / 2 + 0.05 * Math.cos(a), y0 + h - 0.1 + 0.05 * Math.sin(a), uit - 0.05, 0.8)
  }
  for (const s of [-1, 1]) for (let z = 0; z < uit; z += 0.09) for (let y = 0.08; y < h; y += STAP) punt(s * (BREED / 2 - 0.05), y0 + y, z, 0.6)
  // consoles onder de plaat van het verdiep erboven
  for (const [a, b] of rij.cons) {
    const vt = rij === RIJEN[1] ? 402 : rij === RIJEN[2] ? 640 : 910
    const yt = yVan(vt)
    for (let x = xVan(a, vt); x < xVan(b, vt); x += STAP)
      for (let d = 0; d < 0.82; d += STAP) {
        const t = d / 0.82
        punt(x, yt - 0.13 - d, 0.6 * (1 - t) ** 1.6 + 0.06 * Math.sin(t * 9) + 0.06, 0.55 + 0.4 * licht(a + ((x - xVan(a, vt)) / (xVan(b, vt) - xVan(a, vt))) * (b - a), vt + d * 76))
      }
    for (const x of [xVan(a, vt), xVan(b, vt)])
      for (let d = 0; d < 0.82; d += STAP) {
        const uitst = 0.6 * (1 - d / 0.82) ** 1.6 + 0.06
        for (let z = 0; z < uitst; z += STAP * 1.3) punt(x, yt - 0.13 - d, z, 0.6)
      }
  }
}

// 3. dak, schouw en stoep
for (let i = 0; i < 9000; i++) punt((r() - 0.5) * BREED, HOOG, 0.62 - r() * r() * 9, 0.35)
for (let y = 0; y < 1.15; y += STAP) for (let a = 0; a < 6.28; a += 0.09) punt(xVan(87, V0) + 0.17 * Math.cos(a), HOOG + y, -1.1 + 0.17 * Math.sin(a), 0.7)
for (let z = 0.05; z < 5; z += STAP * 1.9)
  for (let x = -BREED; x < BREED; x += STAP * 1.9) {
    const weg = Math.exp(-((z / 2.2) ** 2)) * Math.exp(-((Math.abs(x) / (BREED * 0.62)) ** 6))
    const voeg = Math.abs((((x / 0.3) % 1) + 1) % 1 - 0.5) > 0.44 || Math.abs((((z / 0.3) % 1) + 1) % 1 - 0.5) > 0.44
    if (r() < weg) punt(x, 0, z, voeg ? 0.18 : 0.5)
  }

const klaar = schrijfWolk(join(wortel, 'content/gevel.bin'), Float32Array.from(xyz), Float32Array.from(rgb), [BREED, HOOG, 1.4], { stap: STAP, trap })
console.log(`  Gevel klaar: ${klaar.punten.toLocaleString('nl-BE')} punten, ${(klaar.bytes / 1e6).toFixed(1)} MB`)
