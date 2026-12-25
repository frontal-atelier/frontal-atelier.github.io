// Zet een Postshot-export (.ply) om naar de pointcloud van een ruimte.
//
//   npm run scan -- "D:/scans/laurens.ply" laurens
//
// Opties (allemaal optioneel):
//   --hoogte 3.1     echte hoogte van vloer tot plafond in meter (bepaalt de schaal)
//   --kijk 90        draai de ruimte 0, 90, 180 of 270 graden (welke muur is de achterwand?)
//   --draai 12       vaste draaiing in graden in plaats van automatisch rechtzetten
//   --op -y          welke as wijst omhoog in het bestand: -y (Postshot), y, z of -z
//   --punten 700000  ongeveer hoeveel punten er in het bestand mogen
//   --marge 0.15     hoeveel meter buiten de muren nog mee mag
import { openSync, readSync, closeSync, statSync, existsSync } from 'node:fs'
import { resolve, dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { schrijfWolk, maakToeval, rooster } from './wolk.mjs'

const wortel = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const stop = (t) => {
  console.error(`\n  ${t}\n`)
  process.exit(1)
}

// "--op -y" botst met parseArgs, dus maak er eerst "--op=-y" van
const ruw = process.argv.slice(2)
for (let i = 0; i < ruw.length - 1; i++)
  if (/^--\w+$/.test(ruw[i]) && /^-[\dxyz.]/.test(ruw[i + 1])) ruw.splice(i, 2, `${ruw[i]}=${ruw[i + 1]}`)
const { values: opt, positionals } = parseArgs({
  args: ruw,
  allowPositionals: true,
  options: {
    hoogte: { type: 'string', default: '3' },
    kijk: { type: 'string', default: '0' },
    draai: { type: 'string', default: 'auto' },
    op: { type: 'string', default: '-y' },
    punten: { type: 'string', default: '700000' },
    marge: { type: 'string', default: '0.15' },
  },
})
const [bron, ruimte] = positionals
if (!bron || !ruimte) stop('Gebruik: npm run scan -- <bestand.ply> <map-van-de-ruimte>')
if (!existsSync(bron)) stop(`Bestand niet gevonden: ${bron}`)
const doelmap = join(wortel, 'content/ruimtes', ruimte)
if (!existsSync(doelmap)) stop(`Er is geen map content/ruimtes/${ruimte}`)

// ---------- PLY inlezen ----------
const MATEN = { char: 1, uchar: 1, int8: 1, uint8: 1, short: 2, ushort: 2, int16: 2, uint16: 2, int: 4, uint: 4, int32: 4, uint32: 4, float: 4, float32: 4, double: 8, float64: 8 }
const LEES = {
  float: 'readFloatLE', float32: 'readFloatLE', double: 'readDoubleLE', float64: 'readDoubleLE',
  uchar: 'readUInt8', uint8: 'readUInt8', char: 'readInt8', int8: 'readInt8',
  ushort: 'readUInt16LE', uint16: 'readUInt16LE', short: 'readInt16LE', int16: 'readInt16LE',
  uint: 'readUInt32LE', uint32: 'readUInt32LE', int: 'readInt32LE', int32: 'readInt32LE',
}
const fd = openSync(bron, 'r')
const begin = Buffer.alloc(Math.min(65536, statSync(bron).size))
readSync(fd, begin, 0, begin.length, 0)
const kopEinde = begin.indexOf('end_header\n')
if (begin.toString('latin1', 0, 3) !== 'ply' || kopEinde < 0) stop('Dit is geen leesbaar .ply-bestand.')
const kop = begin.toString('latin1', 0, kopEinde).split(/\r?\n/)
if (!kop.some((r) => r.startsWith('format binary_little_endian'))) stop('Alleen binaire .ply-bestanden werken. Kies in Postshot of CloudCompare voor binary PLY.')
let n = 0
let stap = 0
let inVertex = false
const veld = {}
for (const r of kop) {
  const w = r.trim().split(/\s+/)
  if (w[0] === 'element') {
    inVertex = w[1] === 'vertex'
    if (inVertex) n = +w[2]
  } else if (w[0] === 'property' && inVertex) {
    if (w[1] === 'list') stop('Dit .ply-bestand heeft lijstvelden op de punten; exporteer opnieuw als splat of pointcloud.')
    veld[w[2]] = { plek: stap, lees: LEES[w[1]], type: w[1] }
    stap += MATEN[w[1]]
  }
}
const isSplat = 'f_dc_0' in veld && 'scale_0' in veld && 'rot_0' in veld
const isPunten = 'red' in veld && 'green' in veld && 'blue' in veld
if (!isSplat && !isPunten) stop('Ik vind geen kleuren in dit bestand (geen splat en geen gekleurde pointcloud).')
console.log(`\n  ${isSplat ? 'Gaussian splat' : 'Pointcloud'} met ${n.toLocaleString('nl-BE')} punten inlezen`)

const namen = isSplat
  ? ['x', 'y', 'z', 'f_dc_0', 'f_dc_1', 'f_dc_2', 'opacity', 'scale_0', 'scale_1', 'scale_2', 'rot_0', 'rot_1', 'rot_2', 'rot_3']
  : ['x', 'y', 'z', 'red', 'green', 'blue']
const K = namen.length
const d = new Float32Array(n * K)
{
  const perKeer = Math.floor((64 << 20) / stap)
  const blok = Buffer.alloc(perKeer * stap)
  const velden = namen.map((k) => veld[k])
  const alleFloats = velden.every((v) => /^float/.test(v.type) && v.plek % 4 === 0) && stap % 4 === 0
  let plek = kopEinde + 'end_header\n'.length
  for (let i = 0; i < n; ) {
    const m = Math.min(perKeer, n - i)
    readSync(fd, blok, 0, m * stap, plek)
    plek += m * stap
    if (alleFloats) {
      const f = new Float32Array(blok.buffer, blok.byteOffset, (m * stap) / 4)
      const s = stap / 4
      const p = velden.map((v) => v.plek / 4)
      for (let j = 0; j < m; j++) for (let k = 0; k < K; k++) d[(i + j) * K + k] = f[j * s + p[k]]
    } else for (let j = 0; j < m; j++) for (let k = 0; k < K; k++) d[(i + j) * K + k] = blok[velden[k].lees](j * stap + velden[k].plek)
    i += m
  }
  closeSync(fd)
}

// ---------- rechtzetten ----------
// 1. omhoog-as goed (steeds een draaiing, nooit spiegelen)
const naarOp = { '-y': (x, y, z) => [x, -y, -z], y: (x, y, z) => [x, y, z], z: (x, y, z) => [x, z, -y], '-z': (x, y, z) => [x, -z, y] }[opt.op]
if (!naarOp) stop('--op moet -y, y, z of -z zijn')
const dekking = (i) => (isSplat ? 1 / (1 + Math.exp(-d[i * K + 6])) : 1)
const proef = []
const sprong = Math.max(1, Math.floor(n / 250000))
for (let i = 0; i < n; i += sprong) if (dekking(i) > 0.3) proef.push(naarOp(d[i * K], d[i * K + 1], d[i * K + 2]))
const kwantiel = (a, q) => a[Math.min(a.length - 1, Math.floor(a.length * q))]

// 2. vloer en plafond: de drukste laag onderaan en bovenaan
const ys = Float64Array.from(proef, (p) => p[1]).sort()
const y0 = kwantiel(ys, 0.005)
const y1 = kwantiel(ys, 0.995)
const B = 160
const telling = new Float64Array(B)
for (const y of ys) {
  const b = Math.floor(((y - y0) / (y1 - y0)) * B)
  if (b >= 0 && b < B) telling[b]++
}
const piek = (van, tot) => {
  let beste = van
  for (let b = van; b < tot; b++) if (telling[b] > telling[beste]) beste = b
  return y0 + ((beste + 0.5) / B) * (y1 - y0)
}
const vloer = piek(0, B * 0.3)
const plafond = piek(Math.floor(B * 0.72), B)
const hoogte = +opt.hoogte
const schaal = hoogte / (plafond - vloer)

// 3. muren recht: de draaiing waarbij de punten het scherpst op lijnen vallen
const muren = proef.filter((p) => p[1] > vloer + 0.15 * (plafond - vloer) && p[1] < plafond - 0.1 * (plafond - vloer))
let graden = +opt.draai
if (opt.draai === 'auto') {
  let beste = -1
  const st = Math.max(1, Math.floor(muren.length / 60000))
  for (let g = -45; g < 45; g++) {
    const c = Math.cos((g * Math.PI) / 180)
    const s = Math.sin((g * Math.PI) / 180)
    const hx = new Map()
    const hz = new Map()
    for (let i = 0; i < muren.length; i += st) {
      const [x, , z] = muren[i]
      const a = Math.round(((c * x + s * z) * schaal) / 0.05)
      const b = Math.round(((-s * x + c * z) * schaal) / 0.05)
      hx.set(a, (hx.get(a) || 0) + 1)
      hz.set(b, (hz.get(b) || 0) + 1)
    }
    let score = 0
    for (const v of hx.values()) score += v * v
    for (const v of hz.values()) score += v * v
    // schuine panelen en afgeschuinde hoeken misleiden: kies de stand met het kleinste grondvlak
    const rand = (h) => {
      const s = [...h.entries()].sort((p, q) => p[0] - q[0])
      const tot = s.reduce((t, p) => t + p[1], 0) * 0.012
      let [i, j, a, b] = [0, s.length - 1, 0, 0]
      while (a < tot) a += s[i++][1]
      while (b < tot) b += s[j--][1]
      return s[j][0] - s[i][0]
    }
    score /= (rand(hx) * rand(hz)) ** 3
    if (score > beste) {
      beste = score
      graden = g
    }
  }
}
const hoek = ((graden + +opt.kijk) * Math.PI) / 180
const ch = Math.cos(hoek)
const sh = Math.sin(hoek)
const draai = ([x, y, z]) => [(ch * x + sh * z) * schaal, (y - vloer) * schaal, (-sh * x + ch * z) * schaal]
const gedraaid = muren.map(draai)
const xs = Float64Array.from(gedraaid, (p) => p[0]).sort()
const zs = Float64Array.from(gedraaid, (p) => p[2]).sort()
const [xa, xb, za, zb] = [kwantiel(xs, 0.012), kwantiel(xs, 0.988), kwantiel(zs, 0.012), kwantiel(zs, 0.988)]
const mx = (xa + xb) / 2
const mz = (za + zb) / 2
const maat = [xb - xa, hoogte, zb - za]
const plaats = (x, y, z) => {
  const p = draai(naarOp(x, y, z))
  return [p[0] - mx, p[1], p[2] - mz]
}

// ---------- punten strooien ----------
// Een splat is een wolkje, geen punt. We strooien punten over elk wolkje, naar
// verhouding van zijn oppervlak: vlakke muren lopen vol, details blijven scherp.
const marge = +opt.marge
const binnen = (p) => Math.abs(p[0]) < maat[0] / 2 + marge && p[1] > -0.08 && p[1] < hoogte + marge && Math.abs(p[2]) < maat[2] / 2 + marge
const doel = isSplat ? 6e6 : n
const r = maakToeval(77)
const normaal = () => {
  let v
  do v = Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(6.28318530718 * r())
  while (Math.abs(v) > 1.8)
  return v
}
const som = new Float64Array(n)
let totaal = 0
for (let i = 0; i < n; i++) {
  const o = i * K
  if (binnen(plaats(d[o], d[o + 1], d[o + 2]))) {
    if (isSplat) {
      const a = dekking(i)
      const s = [Math.exp(d[o + 7]), Math.exp(d[o + 8]), Math.exp(d[o + 9])].map((v) => v * schaal).sort((p, q) => q - p)
      if (a > 0.1 && s[0] < 1.2) totaal += Math.pow(a, 1.3) * Math.pow(Math.max(s[0], 0.002) * Math.max(s[1], 0.002), 0.9)
    } else totaal++
  }
  som[i] = totaal
}
if (!totaal) stop('Geen punten over na het bijsnijden. Klopt --op (de omhoog-as)?')
const xyz = new Float32Array(doel * 3)
const rgb = new Float32Array(doel * 3)
const as = new Uint8Array(doel) // welke kant kijkt het vlak uit
for (let k = 0, i = 0; k < doel; k++) {
  const t = ((k + r()) / doel) * totaal
  while (som[i] < t && i < n - 1) i++
  const o = i * K
  let [x, y, z] = [d[o], d[o + 1], d[o + 2]]
  if (isSplat) {
    let [w, a, b, c] = [d[o + 10], d[o + 11], d[o + 12], d[o + 13]]
    const l = Math.hypot(w, a, b, c) || 1
    ;[w, a, b, c] = [w / l, a / l, b / l, c / l]
    const [p, q, s] = [normaal() * Math.exp(d[o + 7]), normaal() * Math.exp(d[o + 8]), normaal() * Math.exp(d[o + 9])]
    x += (1 - 2 * (b * b + c * c)) * p + 2 * (a * b - w * c) * q + 2 * (a * c + w * b) * s
    y += 2 * (a * b + w * c) * p + (1 - 2 * (a * a + c * c)) * q + 2 * (b * c - w * a) * s
    z += 2 * (a * c - w * b) * p + 2 * (b * c + w * a) * q + (1 - 2 * (a * a + b * b)) * s
    // de dunste kant van een splat staat haaks op het oppervlak
    const plat = d[o + 7] < d[o + 8] ? (d[o + 7] < d[o + 9] ? 0 : 2) : d[o + 8] < d[o + 9] ? 1 : 2
    const nor = plat === 0 ? [1 - 2 * (b * b + c * c), 2 * (a * b + w * c), 2 * (a * c - w * b)] : plat === 1 ? [2 * (a * b - w * c), 1 - 2 * (a * a + c * c), 2 * (b * c + w * a)] : [2 * (a * c + w * b), 2 * (b * c - w * a), 1 - 2 * (a * a + b * b)]
    const [e, f, g] = naarOp(...nor)
    const m = [Math.abs(ch * e + sh * g), Math.abs(f), Math.abs(-sh * e + ch * g)]
    as[k] = m[0] > m[1] ? (m[0] > m[2] ? 0 : 2) : m[1] > m[2] ? 1 : 2
  }
  const u = plaats(x, y, z)
  for (let j = 0; j < 3; j++) {
    xyz[k * 3 + j] = u[j]
    const v = isSplat ? 0.5 + 0.28209479 * d[o + 3 + j] : d[o + 3 + j] / (/^u/.test(veld.red.type) ? 255 : 1)
    rgb[k * 3 + j] = Math.max(0, Math.min(1, v))
  }
}
const uit = join(doelmap, 'scan.bin')
// zoek de fijnste rasterstap waarbij het aantal punten nog past
let fijn = 0.012
let r1 = null
for (let i = 0; i < 6; i++) {
  r1 = rooster({ xyz, rgb, as, stap: fijn, minstens: isSplat ? 3 : 1 })
  const teveel = r1.trap.length / +opt.punten
  if (teveel <= 1.03) break
  fijn *= Math.sqrt(teveel) * 1.01
}
const klaar = schrijfWolk(uit, r1.xyz, r1.rgb, maat, { stap: fijn, trap: r1.trap, kant: r1.kant })
console.log(`  Rechtgezet: ${graden} graden gedraaid, schaal ${schaal.toFixed(3)}, vloer en plafond ${hoogte} m uit elkaar`)
console.log(`  Ruimte: ${maat[0].toFixed(1)} m breed, ${maat[2].toFixed(1)} m diep`)
console.log(`  Klaar: content/ruimtes/${ruimte}/scan.bin (${klaar.punten.toLocaleString('nl-BE')} punten om de ${(fijn * 100).toFixed(1)} cm, ${(klaar.bytes / 1e6).toFixed(1)} MB)`)
console.log(`  Kijk in de browser. Verkeerde muur achteraan? Probeer --kijk 90, 180 of 270.\n`)
