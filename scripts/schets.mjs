// Maakt schetsruimtes: getekende pointclouds die een plaats innemen tot de
// echte scan er is. `npm run schets` maakt ze allemaal, `npm run schets laurens`
// maakt er een. Een ruimte met een echte scan (geen `schets: ja`) blijft af.
import { spawn } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { join, resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { schrijfWolk, maakToeval, rooster } from './wolk.mjs'
import { RUIMTES } from './schetsen.mjs'

const dit = fileURLToPath(import.meta.url)
const wortel = resolve(dirname(dit), '..')
const [wie] = process.argv.slice(2)

if (!wie) {
  // elke ruimte in een eigen proces, tegelijk
  await Promise.all(
    Object.keys(RUIMTES).map(
      (naam) => new Promise((ok, fout) => spawn(process.execPath, [dit, naam], { stdio: 'inherit' }).on('exit', (c) => (c ? fout(new Error(naam)) : ok())))
    )
  )
  process.exit()
}
if (!RUIMTES[wie]) {
  console.error(`Geen schets met de naam ${wie}. Bestaat wel: ${Object.keys(RUIMTES).join(', ')}`)
  process.exit(1)
}
const pad = join(wortel, 'content/ruimtes', wie, 'scan.bin')
const profiel = join(wortel, 'content/ruimtes', wie, 'profiel.md')
if (existsSync(pad) && existsSync(profiel) && !/^schets:\s*(ja|true)/m.test(readFileSync(profiel, 'utf8'))) {
  console.log(`  ${wie}: heeft een echte scan, ik laat die staan`)
  process.exit()
}

const r = maakToeval([...wie].reduce((a, c) => a * 31 + c.charCodeAt(0), 7))
const { maat, dingen, lampen, avond = [0.2, 0.26, 0.5], punten = 230000 } = RUIMTES[wie](r)
const [B, H, D] = maat

// ---------- vormen: waar ligt een punt, en wat raakt een lichtstraal? ----------
// l = plek op de vorm zelf (voor het kleurpatroon), zij = welke kant van een doos
const vormen = dingen.map((v) => {
  const [x, y, z] = v.p
  const c = Math.cos(v.g || 0)
  const s = Math.sin(v.g || 0)
  const wereld = (a, b, d) => [x + c * a + s * d, y + b, z - s * a + c * d]
  const uitN = (q) => [c * q[0] + s * q[2], q[1], -s * q[0] + c * q[2]]
  const basis = { v }
  // R2-reeks: punten verdelen zich gelijkmatig over een vlak, zonder klonters of gaten
  const teller = new Float64Array(6)
  const paar = (i) => {
    const k = ++teller[i]
    return [(k * 0.7548776662466927) % 1, (k * 0.5698402909980532) % 1]
  }
  if (v.t === 'doos') {
    const [b, h, d] = v.m
    const vl = [b * h, b * h, d * h, d * h, b * d, b * d].map((o, i) => (v.zijde === undefined || v.zijde === i ? o : 0))
    const opp = vl.reduce((p, q) => p + q)
    const N = [[0, 0, 1], [0, 0, -1], [1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0]]
    return {
      ...basis, opp, half: [b / 2, h / 2, d / 2], midden: [0, h / 2, 0],
      trek() {
        let t = r() * opp
        let i = 0
        while (i < 5 && t > vl[i]) t -= vl[i++]
        const [a, e] = paar(i).map((k) => k - 0.5)
        const L = [[a * b, (e + 0.5) * h, d / 2], [a * b, (e + 0.5) * h, -d / 2], [b / 2, (e + 0.5) * h, a * d], [-b / 2, (e + 0.5) * h, a * d], [a * b, h, e * d], [a * b, 0, e * d]][i]
        return { p: wereld(...L), n: uitN(N[i]), l: L, zij: i }
      },
    }
  }
  if (v.t === 'buis') {
    // van p naar q, met straal m (en m2 aan het einde)
    const as = v.q.map((k, i) => k - v.p[i])
    const L = Math.hypot(...as)
    const e = as.map((k) => k / L)
    const kruis = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
    const u0 = kruis(e, Math.abs(e[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0])
    const u = u0.map((k) => k / Math.hypot(...u0))
    const w = kruis(e, u)
    const r2 = v.m2 ?? v.m
    const R = Math.max(v.m, r2)
    const lo = [0, 1, 2].map((k) => Math.min(v.p[k], v.q[k]) - R * (1 - Math.abs(e[k])))
    const hi = [0, 1, 2].map((k) => Math.max(v.p[k], v.q[k]) + R * (1 - Math.abs(e[k])))
    const einden = v.dicht ? Math.PI * (v.m ** 2 + r2 ** 2) : 0
    const opp = Math.PI * (v.m + r2) * L + einden
    return {
      v, opp,
      half: hi.map((k, i) => (k - lo[i]) / 2), midden: hi.map((k, i) => (k + lo[i]) / 2),
      trek() {
        const [f0, t] = paar(0)
        const f = f0 * 6.2832
        const rond = [0, 1, 2].map((k) => u[k] * Math.cos(f) + w[k] * Math.sin(f))
        if (r() * opp < einden) {
          const eind = r() < r2 ** 2 / (v.m ** 2 + r2 ** 2) ? 1 : 0
          const rr = Math.sqrt(r()) * (eind ? r2 : v.m)
          return { p: [0, 1, 2].map((k) => v.p[k] + as[k] * eind + rond[k] * rr), n: e.map((k) => (eind ? k : -k)), l: [f, eind * L, rr], zij: 4 }
        }
        const rr = v.m + (r2 - v.m) * t
        return { p: [0, 1, 2].map((k) => v.p[k] + as[k] * t + rond[k] * rr), n: rond, l: [f, t * L, rr], zij: 0 }
      },
    }
  }
  if (v.t === 'bol') {
    const m = typeof v.m === 'number' ? [v.m, v.m, v.m] : v.m
    return {
      ...basis, opp: 4 * Math.PI * Math.cbrt((m[0] * m[1] * m[2]) ** 2), half: m.map((k) => k * 0.75), midden: [0, 0, 0],
      trek() {
        const [a0, f0] = paar(0)
        const a = a0 * 2 - 1
        const f = f0 * 6.2832
        const k = Math.sqrt(1 - a * a)
        const N = [k * Math.cos(f), a, k * Math.sin(f)]
        return { p: wereld(N[0] * m[0], N[1] * m[1], N[2] * m[2]), n: uitN(N), l: N, zij: 0 }
      },
    }
  }
  if (v.t === 'plant') {
    // gebogen bladeren rond een stam: m = [straal, hoogte]
    const [R, hoog] = v.m
    const bladen = v.n || 26
    return {
      ...basis, opp: R * hoog * 6, half: [0, 0, 0], midden: [0, 0, 0], open: true,
      trek() {
        const tak = Math.floor(r() * bladen)
        const f = tak * 2.399
        const h = ((tak + 0.5) / bladen) * hoog
        const uit = r()
        const br = 0.06 * Math.sin(Math.PI * uit) * (r() - 0.5) * 2
        const rad = R * (0.35 + 0.65 * (1 - Math.abs(h / hoog - 0.45))) * uit
        return { p: wereld(Math.cos(f) * rad - Math.sin(f) * br, h + 0.24 * uit - 0.44 * uit * uit, Math.sin(f) * rad + Math.cos(f) * br), n: [0, 1, 0], l: [uit, br, tak], zij: 0 }
      },
    }
  }
  throw new Error(`onbekende vorm ${v.t}`)
})

// ---------- licht: elk punt schiet stralen de ruimte in ----------
const muren = vormen.filter((o) => !o.open && !o.v.licht && !o.v.schil)
const M = muren.length
// platte lijst per hindernis: midden (3), halve maat (3), cos, sin, plek (3)
const T = new Float64Array(M * 11)
muren.forEach((o, i) => {
  const vrij = o.v.t === 'buis'
  T.set([...o.midden, ...o.half, vrij ? 1 : Math.cos(o.v.g || 0), vrij ? 0 : Math.sin(o.v.g || 0), ...(vrij ? [0, 0, 0] : o.v.p)], i * 11)
})
function straal(p, q, ver) {
  let dicht = ver
  let raak = false
  for (let i = 0; i < M * 11; i += 11) {
    const c = T[i + 6]
    const s = T[i + 7]
    const dx = p[0] - T[i + 8]
    const dz = p[2] - T[i + 10]
    let t0 = 0.012
    let t1 = dicht
    // y eerst: die is nooit gedraaid en sluit het meeste uit
    let inv = 1 / (q[1] || 1e-9)
    let u = (T[i + 1] - p[1] + T[i + 9]) * inv
    let h = Math.abs(T[i + 4] * inv)
    if (u - h > t0) t0 = u - h
    if (u + h < t1) t1 = u + h
    if (t0 > t1) continue
    inv = 1 / (c * q[0] - s * q[2] || 1e-9)
    u = (T[i] - (c * dx - s * dz)) * inv
    h = Math.abs(T[i + 3] * inv)
    if (u - h > t0) t0 = u - h
    if (u + h < t1) t1 = u + h
    if (t0 > t1) continue
    inv = 1 / (s * q[0] + c * q[2] || 1e-9)
    u = (T[i + 2] - (s * dx + c * dz)) * inv
    h = Math.abs(T[i + 5] * inv)
    if (u - h > t0) t0 = u - h
    if (u + h < t1) t1 = u + h
    if (t0 <= t1 && t0 > 0.012) {
      dicht = t0
      raak = true
    }
  }
  return raak ? dicht : -1
}
const STRALEN = 20
function belicht(p, n) {
  const L = [0, 0, 0]
  for (const l of lampen) {
    for (let m = 0; m < 3; m++) {
    const naar = l.p.map((k, i) => k + (r() - 0.5) * l.r * 2 - p[i])
    const a = Math.hypot(...naar)
    const e = naar.map((k) => k / a)
    let c = Math.max(0, e[0] * n[0] + e[1] * n[1] + e[2] * n[2])
    if (l.richting) c *= Math.max(0, -(e[0] * l.richting[0] + e[1] * l.richting[1] + e[2] * l.richting[2])) ** 1.5
    if (c <= 0 || straal(p, e, a - 0.06) > 0) continue
    for (let k = 0; k < 3; k++) L[k] += ((l.k * c) / (0.35 + a * a) / 3) * l.rgb[k]
    }
  }
  // avondlucht door de ramen vooraan, en weerkaatsing van de rest van de ruimte
  for (let i = 0; i < STRALEN; i++) {
    const a = r() * 2 - 1
    const f = r() * 6.2832
    const s = Math.sqrt(1 - a * a)
    const q = [n[0] + s * Math.cos(f), n[1] + a, n[2] + s * Math.sin(f)]
    const l = Math.hypot(...q) || 1
    for (let k = 0; k < 3; k++) q[k] /= l
    const ver = straal(p, q, 9)
    if (ver < 0 && q[2] > 0) {
      const t = (D / 2 - p[2]) / q[2]
      const hy = p[1] + q[1] * t
      if (hy > 0.2 && hy < H - 0.3 && Math.abs(p[0] + q[0] * t) < B / 2) {
        for (let k = 0; k < 3; k++) L[k] += (avond[k] * 1.9) / STRALEN
        continue
      }
    }
    const open = ver < 0 ? 1 : Math.min(1, ver / 1.1)
    L[0] += (0.3 * open) / STRALEN
    L[1] += (0.255 * open) / STRALEN
    L[2] += (0.22 * open) / STRALEN
  }
  return L
}

const totaal = vormen.reduce((s, o) => s + o.opp * (o.v.dichtheid || 1), 0)
const xyz = []
const rgb = []
const as = []
for (const o of vormen) {
  const aantal = Math.max(40, Math.round(((o.opp * (o.v.dichtheid || 1)) / totaal) * punten))
  for (let i = 0; i < aantal; i++) {
    const t = o.trek()
    const kl = typeof o.v.kleur === 'function' ? o.v.kleur(t.l, t.p, t.zij) : o.v.kleur
    if (!kl) continue // een gat: raam of deur
    const L = o.v.licht ? [1, 1, 1] : belicht(t.p, o.open ? [0, 0.6, 0.8] : t.n)
    const ruis = 1 + (r() - 0.5) * 0.08
    for (let k = 0; k < 3; k++) {
      xyz.push(t.p[k])
      const w = kl[k] * L[k] * ruis * (o.v.licht ? 1 : 1.5)
      rgb.push(Math.pow(Math.max(0, w / (1 + w * 0.32)), 1 / 1.75))
    }
    const m = t.n.map(Math.abs)
    as.push(m[0] > m[1] ? (m[0] > m[2] ? 0 : 2) : m[1] > m[2] ? 1 : 2)
  }
}
const opp = vormen.reduce((s, o) => s + o.opp, 0)
const raster = rooster({ xyz, rgb, as, stap: Math.sqrt(opp / (punten * 0.62)), minstens: 1 })
const k = schrijfWolk(pad, raster.xyz, raster.rgb, maat, raster)
console.log(`  ${wie}: ${k.punten.toLocaleString('nl-BE')} punten, ${(k.bytes / 1e6).toFixed(1)} MB`)
