// Het puntenformaat van de site: 64 bytes kop, daarna 8 bytes per punt
// (x, y, z als uint16 binnen de doos + kleur als RGB565). De punten liggen op een
// fijn raster en staan van grof naar fijn, en binnen elke stap door elkaar: een
// telefoon leest alleen het begin van het bestand en krijgt zo vanzelf een dunnere,
// maar volledige en even regelmatige ruimte. De laatste twee bits van de kleur zeggen
// welke kant het vlak uitkijkt (1 = x, 2 = y, 3 = z), als dat in de kop aangevinkt staat.
import { writeFileSync, openSync, readSync, closeSync, mkdirSync } from 'node:fs'
import { dirname } from 'node:path'

export const KOP = 64

export function maakToeval(zaad = 1) {
  let a = zaad >>> 0
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/**
 * Legt losse punten op een raster, zoals een dieptecamera dat doet: op een muur
 * vormen ze nette rijen, op ronde dingen hoogtelijnen. `as` zegt per punt welke
 * richting het vlak uitkijkt (0 = x, 1 = y, 2 = z). Zwevende losse punten vallen weg.
 */
export function rooster({ xyz, rgb, as, stap, minstens = 2 }) {
  const n = as.length
  const cel = new Map()
  const som = []
  const R = 4096
  for (let i = 0; i < n; i++) {
    const a = as[i]
    const [b, c] = a === 0 ? [1, 2] : a === 1 ? [0, 2] : [0, 1]
    const ib = Math.round(xyz[i * 3 + b] / stap)
    const ic = Math.round(xyz[i * 3 + c] / stap)
    const diep = xyz[i * 3 + a]
    const sleutel = a + 3 * (ib + R / 2 + R * (ic + R / 2 + R * (Math.floor(diep / (stap * 2.6)) + R / 2)))
    let k = cel.get(sleutel)
    if (k === undefined) {
      k = som.length
      cel.set(sleutel, k)
      som.push(0, 0, 0, 0, 0, a, ib, ic)
    }
    som[k]++
    som[k + 1] += diep
    for (let j = 0; j < 3; j++) som[k + 2 + j] += rgb[i * 3 + j]
  }
  const uit = { xyz: [], rgb: [], trap: [], kant: [], stap }
  for (let k = 0; k < som.length; k += 8) {
    const m = som[k]
    if (m < minstens) continue
    const [a, ib, ic] = [som[k + 5], som[k + 6], som[k + 7]]
    const p = [0, 0, 0]
    const [b, c] = a === 0 ? [1, 2] : a === 1 ? [0, 2] : [0, 1]
    p[a] = som[k + 1] / m
    p[b] = ib * stap
    p[c] = ic * stap
    uit.xyz.push(...p)
    uit.rgb.push(som[k + 2] / m, som[k + 3] / m, som[k + 4] / m)
    uit.trap.push(trapVan(ib, ic))
    uit.kant.push(a + 1)
  }
  return uit
}
/** 0 = grofste raster, 2 = fijnste. */
export const trapVan = (i, j) => (i % 4 === 0 && j % 4 === 0 ? 0 : i % 2 === 0 && j % 2 === 0 ? 1 : 2)

/**
 * xyz en rgb zijn platte arrays (rgb 0..1); maat = [breedte, hoogte, diepte] in meter.
 * stap = afstand tussen twee punten in meter, trap = per punt hoe grof het raster is,
 * kant = per punt welke richting het vlak uitkijkt (1 = x, 2 = y, 3 = z).
 */
export function schrijfWolk(pad, xyz, rgb, maat, { zaad = 7, stap = 0, trap: trappen = null, kant = null } = {}) {
  const n = xyz.length / 3
  const r = maakToeval(zaad)
  const min = [Infinity, Infinity, Infinity]
  const max = [-Infinity, -Infinity, -Infinity]
  for (let i = 0; i < n; i++)
    for (let k = 0; k < 3; k++) {
      const v = xyz[i * 3 + k]
      if (v < min[k]) min[k] = v
      if (v > max[k]) max[k] = v
    }
  const volgorde = new Uint32Array(n)
  for (let i = 0; i < n; i++) volgorde[i] = i
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1))
    const t = volgorde[i]
    volgorde[i] = volgorde[j]
    volgorde[j] = t
  }
  if (trappen) volgorde.sort((a, b) => trappen[a] - trappen[b]) // sorteren is stabiel: binnen een trap blijft het door elkaar
  const buf = Buffer.alloc(KOP + n * 8)
  buf.write('FRA1', 0, 'latin1')
  buf.writeUInt32LE(n, 4)
  for (let k = 0; k < 3; k++) {
    buf.writeFloatLE(min[k], 8 + k * 4)
    buf.writeFloatLE(max[k], 20 + k * 4)
    buf.writeFloatLE(maat[k], 32 + k * 4)
  }
  buf.writeFloatLE(stap, 44)
  buf.writeUInt32LE(kant ? 1 : 0, 48)
  const data = new Uint16Array(buf.buffer, buf.byteOffset + KOP, n * 4)
  const trap = (v, m) => Math.max(0, Math.min(m, Math.floor(v * m + r()))) // dithering tegen kleurbanden
  for (let o = 0; o < n; o++) {
    const i = volgorde[o]
    for (let k = 0; k < 3; k++)
      data[o * 4 + k] = Math.round(((xyz[i * 3 + k] - min[k]) / (max[k] - min[k] || 1)) * 65535)
    const blauw = kant ? (trap(rgb[i * 3 + 2], 7) << 2) | kant[i] : trap(rgb[i * 3 + 2], 31)
    data[o * 4 + 3] = (trap(rgb[i * 3], 31) << 11) | (trap(rgb[i * 3 + 1], 63) << 5) | blauw
  }
  mkdirSync(dirname(pad), { recursive: true })
  writeFileSync(pad, buf)
  return { punten: n, bytes: buf.length }
}

/** Leest alleen de kop: aantal punten, begrenzing en afmetingen van de ruimte. */
export function leesKop(pad) {
  const b = Buffer.alloc(KOP)
  const f = openSync(pad, 'r')
  readSync(f, b, 0, KOP, 0)
  closeSync(f)
  if (b.toString('latin1', 0, 4) !== 'FRA1') throw new Error(`${pad} is geen puntenbestand van deze site`)
  const drie = (o) => [0, 1, 2].map((k) => b.readFloatLE(o + k * 4))
  return { punten: b.readUInt32LE(4), min: drie(8), max: drie(20), maat: drie(32).map((v) => +v.toFixed(3)), stap: +b.readFloatLE(44).toFixed(4), kant: b.readUInt32LE(48) === 1 }
}

