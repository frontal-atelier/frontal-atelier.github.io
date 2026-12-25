// Het puntenformaat van de site: 64 bytes kop, daarna 8 bytes per punt
// (x, y, z als uint16 binnen de doos + kleur als RGB565). De punten staan in
// willekeurige volgorde: een telefoon leest alleen het begin van het bestand en
// krijgt zo vanzelf een dunnere, maar volledige ruimte.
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

/** xyz en rgb zijn platte arrays (rgb 0..1); maat = [breedte, hoogte, diepte] in meter. */
export function schrijfWolk(pad, xyz, rgb, maat, zaad = 7) {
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
  const buf = Buffer.alloc(KOP + n * 8)
  buf.write('FRA1', 0, 'latin1')
  buf.writeUInt32LE(n, 4)
  for (let k = 0; k < 3; k++) {
    buf.writeFloatLE(min[k], 8 + k * 4)
    buf.writeFloatLE(max[k], 20 + k * 4)
    buf.writeFloatLE(maat[k], 32 + k * 4)
  }
  const data = new Uint16Array(buf.buffer, buf.byteOffset + KOP, n * 4)
  const trap = (v, m) => Math.max(0, Math.min(m, Math.floor(v * m + r()))) // dithering tegen kleurbanden
  for (let o = 0; o < n; o++) {
    const i = volgorde[o]
    for (let k = 0; k < 3; k++)
      data[o * 4 + k] = Math.round(((xyz[i * 3 + k] - min[k]) / (max[k] - min[k] || 1)) * 65535)
    data[o * 4 + 3] = (trap(rgb[i * 3], 31) << 11) | (trap(rgb[i * 3 + 1], 63) << 5) | trap(rgb[i * 3 + 2], 31)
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
  return { punten: b.readUInt32LE(4), min: drie(8), max: drie(20), maat: drie(32).map((v) => +v.toFixed(3)) }
}

