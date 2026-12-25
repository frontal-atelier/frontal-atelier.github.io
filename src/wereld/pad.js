// Waar je kan lopen: het pad dat de camera door het gebouw heeft gevolgd. Je mag
// overal tot een halve meter naast dat pad staan, zo loop je vanzelf door de deuren
// en de trappen op. De punten staan op ooghoogte.
const RUIM = 0.5

export class Pad {
  constructor(punten) {
    this.p = punten
    this.buren = punten.map((a, i) => {
      const uit = []
      punten.forEach((b, j) => {
        const d = Math.hypot(a[0] - b[0], (a[1] - b[1]) * 1.2, a[2] - b[2])
        if (i !== j && (d < 0.42 || Math.abs(i - j) === 1)) uit.push([j, d])
      })
      return uit
    })
  }

  /** Dichtste punt van het pad op (ongeveer) dezelfde hoogte. */
  dichtst(b, hoogte = 0.9) {
    let beste = -1
    let ver = Infinity
    this.p.forEach((q, i) => {
      const dy = Math.abs(q[1] - b.y)
      if (dy > hoogte) return
      const d = Math.hypot(q[0] - b.x, q[2] - b.z) + dy * 0.4
      if (d < ver) [ver, beste] = [d, i]
    })
    return beste < 0 && hoogte < 50 ? this.dichtst(b, 99) : beste
  }

  /** Houdt b = {x, y, z} op het pad en zet y op ooghoogte. */
  hou(b) {
    const q = this.p[this.dichtst(b)]
    const d = Math.hypot(b.x - q[0], b.z - q[2])
    if (d > RUIM) {
      b.x = q[0] + ((b.x - q[0]) * RUIM) / d
      b.z = q[2] + ((b.z - q[2]) * RUIM) / d
    }
    let som = 1e-6
    let y = b.y * 1e-6
    for (const n of this.p) {
      if (Math.abs(n[1] - q[1]) > 0.7) continue
      const w = Math.exp(-((n[0] - b.x) ** 2 + (n[2] - b.z) ** 2) / 0.12)
      som += w
      y += n[1] * w
    }
    b.y = y / som
  }

  /** Afstand te voet van punt i naar alle andere punten. */
  afstanden(i) {
    const d = new Float64Array(this.p.length).fill(Infinity)
    const via = new Int32Array(this.p.length).fill(-1)
    const open = new Set([i])
    d[i] = 0
    while (open.size) {
      let k = -1
      for (const o of open) if (k < 0 || d[o] < d[k]) k = o
      open.delete(k)
      for (const [j, w] of this.buren[k])
        if (d[k] + w < d[j]) {
          d[j] = d[k] + w
          via[j] = k
          open.add(j)
        }
    }
    return { d, via }
  }

  /** De weg van b naar doel als vloeiende lijn: { punten, lengte }. */
  route(b, doel) {
    const { via } = this.afstanden(this.dichtst(b))
    const lijn = [[doel.x, doel.y, doel.z]]
    for (let i = this.dichtst(doel); i >= 0; i = via[i]) lijn.push([...this.p[i]])
    lijn.push([b.x, b.y, b.z])
    lijn.reverse()
    // hoeken afronden
    for (let k = 0; k < 14; k++)
      for (let i = 1; i < lijn.length - 1; i++) for (let a = 0; a < 3; a++) lijn[i][a] += ((lijn[i - 1][a] + lijn[i + 1][a]) / 2 - lijn[i][a]) * 0.5
    const af = [0]
    for (let i = 1; i < lijn.length; i++) af.push(af[i - 1] + Math.hypot(...lijn[i].map((v, a) => v - lijn[i - 1][a])))
    return { punten: lijn, af, lengte: af.at(-1) }
  }
}

/** Plek op een route na s meter. */
export function opRoute(r, s) {
  s = Math.max(0, Math.min(r.lengte, s))
  let i = 1
  while (i < r.af.length - 1 && r.af[i] < s) i++
  const t = (s - r.af[i - 1]) / (r.af[i] - r.af[i - 1] || 1)
  return r.punten[i].map((v, a) => r.punten[i - 1][a] + (v - r.punten[i - 1][a]) * t)
}
