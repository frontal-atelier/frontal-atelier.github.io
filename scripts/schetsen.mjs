// De inhoud van de schetsruimtes. Alles in meter; x = links/rechts, y = omhoog,
// z = diepte (de straatkant is +z, daar kijkt de bezoeker naar binnen).
// Het gebouw zelf volgt de foto's: ossenbloedrode planken, blauwe openslaande
// ramen met een smeedijzeren balkon, roze-beige deurlijsten, platen aan het plafond.
const doos = (p, m, kleur, g = 0, extra = {}) => ({ t: 'doos', p, m, kleur, g, ...extra })
const buis = (p, q, m, kleur, extra = {}) => ({ t: 'buis', p, q, m, kleur, ...extra })
const bol = (p, m, kleur, extra = {}) => ({ t: 'bol', p, m, kleur, ...extra })
const plant = (p, m, kleur, extra = {}) => ({ t: 'plant', p, m, kleur, ...extra })

const ZWART = [0.035, 0.035, 0.04]
const METAAL = [0.3, 0.31, 0.33]
const HOUT = [0.46, 0.29, 0.15]
const WIT = [0.86, 0.84, 0.8]
const LIJST = [0.62, 0.44, 0.38]
const BLAUW = [0.02, 0.09, 0.3]
const GROEN = [0.1, 0.24, 0.08]

const hash = (a, b = 0) => {
  const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453
  return s - Math.floor(s)
}
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t)

// ossenbloedrode planken, met naden en slijtage
const planken = ([x, , z]) => {
  const n = Math.floor(x / 0.13)
  const naad = Math.abs(x / 0.13 - n - 0.5) > 0.45
  const kops = Math.abs(((z + hash(n) * 3) % 2.2) - 1.1) < 0.012
  if (naad || kops) return [0.05, 0.015, 0.02]
  const slijt = hash(Math.floor(x * 9), Math.floor(z * 7)) > 0.93 ? 0.35 : 0
  return mix(mix([0.26, 0.065, 0.075], [0.34, 0.1, 0.1], hash(n, 3)), [0.5, 0.36, 0.24], slijt)
}
const platen = ([x, , z]) => (Math.abs((((x % 1.2) + 1.2) % 1.2) - 0.6) > 0.588 || Math.abs((((z % 0.6) + 0.6) % 0.6) - 0.3) > 0.29 ? [0.4, 0.39, 0.37] : WIT)
const pleister = (p) => mix(WIT, [0.7, 0.66, 0.58], 0.5 * hash(Math.floor(p[0] * 2.3 + p[2] * 3.1), Math.floor(p[1] * 2.1)) ** 3)

// de lege kamer: vloer, plafond, muren en een straatgevel met openslaande ramen
function kamer(B, H, D, { vloer = planken, muur = pleister, plafond = platen, ramen = 2, raam = BLAUW, deur = -0.32, plint = LIJST } = {}) {
  const d = 0.05
  const dx = deur === null ? null : deur * B
  const achter = (l, p) => {
    if (dx !== null && Math.abs(p[0] - dx) < 0.5 && p[1] < 2.25) {
      const a = Math.abs(p[0] - dx)
      if (a > 0.41 || p[1] > 2.12) return LIJST
      const paneel = a > 0.29 || Math.abs(p[1] - 1.05) < 0.06 || p[1] < 0.14 || p[1] > 2.0
      return paneel ? [0.6, 0.45, 0.4] : [0.5, 0.36, 0.32]
    }
    return p[1] < 0.12 ? plint : muur(p)
  }
  const zij = (l, p) => (p[1] < 0.12 ? plint : muur(p))
  const bw = 1.05
  const gevel = (l, p) => {
    for (let i = 0; i < ramen; i++) {
      const mx = ((i + 0.5) / ramen - 0.5) * B
      const a = Math.abs(p[0] - mx)
      if (a < bw / 2 + 0.09 && p[1] < 2.55) {
        if (a > bw / 2 || p[1] > 2.46) return LIJST
        const kader = a > bw / 2 - 0.07 || a < 0.05 || Math.abs(p[1] - 1.95) < 0.04 || p[1] < 0.32 || p[1] > 2.4
        return kader ? raam : null
      }
    }
    return p[1] < 0.12 ? plint : muur(p)
  }
  const uit = [
    doos([0, -d, 0], [B, d, D], (l, p, z) => (z === 4 ? vloer(p) : [0.1, 0.08, 0.07]), 0, { dichtheid: 1.1, zijde: 4 }),
    doos([0, H, 0], [B, d, D], (l, p, z) => (z === 5 ? plafond(p) : [0.1, 0.08, 0.07]), 0, { dichtheid: 0.75, zijde: 5 }),
    doos([0, 0, -D / 2 - d / 2], [B, H, d], achter, 0, { dichtheid: 1.1, zijde: 0 }),
    doos([-B / 2 - d / 2, 0, 0], [d, H, D], zij, 0, { dichtheid: 0.8, zijde: 2 }),
    doos([B / 2 + d / 2, 0, 0], [d, H, D], zij, 0, { dichtheid: 0.8, zijde: 3 }),
    doos([0, 0, D / 2 + d / 2], [B, H, d], gevel, 0, { schil: true, dichtheid: 0.8, zijde: 1 }),
  ]
  // smeedijzeren balkon
  if (ramen) {
    uit.push(buis([-B / 2, 0.98, D / 2 + 0.18], [B / 2, 0.98, D / 2 + 0.18], 0.02, ZWART, { schil: true, dichtheid: 3 }))
    for (let x = -B / 2; x <= B / 2; x += 0.16) uit.push(buis([x, 0.08, D / 2 + 0.18], [x, 0.98, D / 2 + 0.18], 0.008, ZWART, { schil: true, dichtheid: 3 }))
  }
  return uit
}

function tafel(x, z, b, d, g = 0, blad = HOUT, h = 0.75) {
  const uit = [doos([x, h - 0.04, z], [b, 0.04, d], blad, g, { dichtheid: 1.6 })]
  for (const [i, j] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const a = i * (b / 2 - 0.05)
    const e = j * (d / 2 - 0.05)
    const px = x + Math.cos(g) * a + Math.sin(g) * e
    const pz = z - Math.sin(g) * a + Math.cos(g) * e
    uit.push(buis([px, 0, pz], [px, h - 0.04, pz], 0.02, ZWART, { dichtheid: 2 }))
  }
  return uit
}
function stoel(x, z, g, kleur) {
  const w = (a, b) => [x + Math.cos(g) * a + Math.sin(g) * b, z - Math.sin(g) * a + Math.cos(g) * b]
  const [rx, rz] = w(0, 0.23)
  const uit = [doos([x, 0.45, z], [0.48, 0.07, 0.48], kleur, g, { dichtheid: 2 }), doos([rx, 0.55, rz], [0.46, 0.45, 0.06], kleur, g, { dichtheid: 2 }), buis([x, 0.08, z], [x, 0.45, z], 0.025, METAAL, { dichtheid: 2 })]
  for (let i = 0; i < 5; i++) uit.push(buis([x, 0.1, z], [x + Math.cos(i * 1.257) * 0.28, 0.05, z + Math.sin(i * 1.257) * 0.28], 0.015, METAAL, { dichtheid: 2 }))
  return uit
}
const scherm = (x, y, z, b, h, g, beeld) => [
  doos([x, y, z], [b, h, 0.03], (l, p, s) => (s === 0 && Math.abs(l[0]) < b / 2 - 0.015 && l[1] > 0.015 && l[1] < h - 0.015 ? beeld(l[0] / b, l[1] / h) : ZWART), g, { dichtheid: 4, licht: true }),
  buis([x, y - 0.14, z], [x, y, z], 0.02, ZWART, { dichtheid: 2 }),
]
function kast(x, z, b, h, d, g, vakken, r, wand = HOUT) {
  const uit = []
  const op = (a, y, e, m, k, extra) => uit.push(doos([x + Math.cos(g) * a + Math.sin(g) * e, y, z - Math.sin(g) * a + Math.cos(g) * e], m, k, g, extra))
  op(-b / 2, 0, 0, [0.025, h, d], wand)
  op(b / 2, 0, 0, [0.025, h, d], wand)
  for (let i = 0; i <= vakken; i++) op(0, (i / vakken) * (h - 0.03), 0, [b, 0.025, d], wand)
  for (let i = 0; i < vakken; i++) {
    let a = -b / 2 + 0.04
    while (a < b / 2 - 0.1) {
      const br = 0.03 + r() * 0.12
      const ho = (h / vakken) * (0.4 + r() * 0.45)
      if (r() > 0.18) {
        const t = r()
        op(a + br / 2, (i / vakken) * (h - 0.03) + 0.025, 0, [br * 0.92, ho, d * 0.75], t < 0.3 ? ZWART : t < 0.5 ? WIT : t < 0.65 ? [0.02, 0.08, 0.5] : t < 0.8 ? [0.45, 0.06, 0.05] : [0.5, 0.36, 0.2])
      }
      a += br + 0.01
    }
  }
  return uit
}
function schouw(x, D, z = -D / 2) {
  const M = [0.5, 0.42, 0.38]
  return [
    doos([x, 0, z + 0.16], [1.5, 2.95, 0.32], pleister, 0),
    doos([x - 0.58, 0, z + 0.36], [0.18, 1.05, 0.1], M, 0, { dichtheid: 2 }),
    doos([x + 0.58, 0, z + 0.36], [0.18, 1.05, 0.1], M, 0, { dichtheid: 2 }),
    doos([x, 1.05, z + 0.38], [1.5, 0.06, 0.2], M, 0, { dichtheid: 2 }),
    doos([x, 0, z + 0.34], [0.95, 0.92, 0.03], (l) => (Math.abs(l[0]) < 0.34 && l[1] < 0.72 ? [0.012, 0.01, 0.01] : [0.2, 0.15, 0.14]), 0, { dichtheid: 2 }),
  ]
}
const pot = (x, z, m = 0.16, h = 0.3, kleur = [0.5, 0.2, 0.1]) => buis([x, 0, z], [x, h, z], m * 0.8, kleur, { m2: m, dichtheid: 2 })
const blad = (l) => mix(GROEN, [0.26, 0.45, 0.14], l[0] * hash(l[2]))
const statief = (x, z, h, w = 0.38) => [0, 1, 2].map((i) => buis([x, h, z], [x + Math.cos(i * 2.094 + 0.4) * w, 0, z + Math.sin(i * 2.094 + 0.4) * w], 0.013, ZWART, { dichtheid: 3 }))
const peer = (x, y, z, rgb = [1, 0.84, 0.6], m = 0.05) => bol([x, y, z], m, rgb, { licht: true, dichtheid: 5 })
function hanglamp(x, z, H, y = 2.05) {
  return [buis([x, y + 0.16, z], [x, H, z], 0.006, ZWART, { dichtheid: 3 }), buis([x, y + 0.16, z], [x, y, z], 0.05, METAAL, { m2: 0.24, dichtheid: 3 }), peer(x, y + 0.02, z)]
}
const warm = [1, 0.74, 0.46]
const koel = [0.72, 0.84, 1]

export const RUIMTES = {
  // ---------- eerste verdiep ----------
  michiel(r) {
    const [B, H, D] = [6.3, 3, 5.2]
    const dingen = [
      ...kamer(B, H, D, { deur: 0.36 }),
      ...tafel(-0.75, -1.35, 2.4, 0.85),
      ...stoel(-0.75, -0.45, 0.15, ZWART),
      ...scherm(-0.75, 0.95, -1.6, 0.95, 0.42, 0, (u, v) => (hash(Math.floor(u * 60), Math.floor(v * 9)) > 0.45 && Math.abs(v * 9 - Math.floor(v * 9) - 0.5) < 0.34 ? [0.12, 0.4, 0.95] : [0.02, 0.03, 0.06])),
      // klein klavier en twee rekken met toestellen
      doos([-0.75, 0.75, -1.12], [1.2, 0.08, 0.32], (l, p, s) => (s === 4 ? (l[2] > -0.02 ? (Math.abs(((l[0] / 0.026) % 1 + 1) % 1 - 0.5) > 0.42 ? ZWART : WIT) : ZWART) : ZWART), 0, { dichtheid: 5 }),
      ...[-2.3, 0.95].flatMap((x) => [
        doos([x, 0, -1.75], [0.55, 1.25, 0.5], (l, p, s) => (s === 0 ? (Math.abs(((l[1] / 0.135) % 1) - 0.5) > 0.46 ? ZWART : hash(Math.floor(l[0] * 34), Math.floor(l[1] * 30) + x * 9) > 0.86 ? [0.95, 0.7, 0.35] : mix([0.09, 0.09, 0.1], [0.3, 0.3, 0.32], hash(Math.floor(l[1] / 0.135), x))) : HOUT), 0, { dichtheid: 3 }),
      ]),
      // gitaren aan de zijmuur en een versterker
      ...[0, 1, 2].flatMap((i) => {
        const z = -1.7 + i * 0.72
        const k = [[0.55, 0.28, 0.05], [0.4, 0.04, 0.04], [0.05, 0.13, 0.32]][i]
        return [bol([B / 2 - 0.1, 1.2, z], [0.05, 0.23, 0.18], k, { dichtheid: 3 }), bol([B / 2 - 0.1, 1.48, z], [0.05, 0.16, 0.14], k, { dichtheid: 3 }), buis([B / 2 - 0.08, 1.5, z], [B / 2 - 0.08, 2.2, z], 0.022, HOUT, { dichtheid: 3 })]
      }),
      doos([2.2, 0, 0.75], [0.62, 0.52, 0.28], (l, p, s) => (s === 3 || s === 0 ? (l[1] > 0.42 ? [0.4, 0.4, 0.4] : [0.14, 0.11, 0.07]) : ZWART), -1.2, { dichtheid: 3 }),
      ...statief(0.6, 0.2, 1.1), buis([0.6, 1.1, 0.2], [0.25, 1.62, 0.35], 0.012, ZWART, { dichtheid: 3 }), bol([0.23, 1.66, 0.36], [0.045, 0.08, 0.045], METAAL, { dichtheid: 5 }),
      doos([0.1, 0, 0.55], [2.4, 0.012, 1.7], (l) => (Math.abs(l[0]) > 1.12 || Math.abs(l[2]) > 0.77 ? [0.5, 0.35, 0.2] : hash(Math.floor((l[0] + l[2]) * 6), Math.floor((l[0] - l[2]) * 6)) > 0.5 ? [0.3, 0.05, 0.05] : [0.05, 0.06, 0.2]), 0.12, { dichtheid: 1.5 }),
      ...hanglamp(-0.75, -0.9, H, 2.1), pot(-2.35, 0.55), plant([-2.35, 0.3, 0.55], [0.55, 1.25], blad),
    ]
    return { maat: [B, H, D], dingen, lampen: [{ p: [-0.75, 2.02, -0.9], r: 0.08, k: 3, rgb: warm }, { p: [2.1, 1.5, 1.2], r: 0.1, k: 1.1, rgb: [1, 0.55, 0.3] }, { p: [-0.75, 1.15, -1.3], r: 0.2, k: 0.45, rgb: [0.3, 0.55, 1] }] }
  },

  // ---------- tweede verdiep ----------
  victor(r) {
    const [B, H, D] = [4.6, 3, 5.4]
    const vensters = (u, v) => (v < 0.3 ? (hash(Math.floor(u * 26), Math.floor(v * 16)) > 0.4 ? mix([0.1, 0.5, 0.4], [0.7, 0.3, 0.1], hash(Math.floor(v * 16))) : [0.05, 0.05, 0.06]) : Math.hypot(u * 1.8, v - 0.65) < 0.22 ? [0.15, 0.3, 1] : [0.03, 0.04, 0.1])
    const dingen = [
      ...kamer(B, H, D, { deur: -0.34 }),
      ...schouw(1.0, D),
      ...tafel(-1.0, -0.65, 2.0, 0.8, 1.571, [0.6, 0.55, 0.48]),
      ...scherm(-1.25, 0.95, -1.15, 0.8, 0.46, 1.35, vensters),
      ...scherm(-1.25, 0.95, -0.25, 0.8, 0.46, 1.78, (u, v) => mix([0.02, 0.05, 0.3], [0.15, 0.32, 1], hash(Math.floor(u * 70), Math.floor(v * 40)) * v)),
      ...stoel(-0.2, -0.65, 1.571, [0.03, 0.09, 0.5]),
      ...[-1.55, 0.25].map((z) => doos([-1.3, 0.75, z], [0.2, 0.32, 0.22], (l, p, s) => (s === 0 && (Math.hypot(l[0], l[1] - 0.12) < 0.07 || Math.hypot(l[0], l[1] - 0.24) < 0.03) ? [0.2, 0.2, 0.2] : ZWART), 1.45, { dichtheid: 4 })),
      // projectie boven de schouw
      doos([1.0, 1.35, -D / 2 + 0.34], [1.3, 0.95, 0.02], (l) => { const u = l[0] / 1.3, v = l[1] / 0.95 - 0.5; return Math.abs(u) > 0.48 || Math.abs(v) > 0.47 ? WIT : mix([0.01, 0.02, 0.2], [0.15, 0.31, 1], Math.min(1, Math.abs(Math.sin(18 * Math.hypot(u, v) + 3 * Math.atan2(v, u))) ** 3)) }, 0, { licht: true, dichtheid: 4 }),
      // camera op statief
      ...statief(0.75, 0.55, 1.35), doos([0.75, 1.36, 0.55], [0.16, 0.16, 0.3], ZWART, 0.7, { dichtheid: 5 }), buis([0.66, 1.44, 0.44], [0.53, 1.44, 0.29], 0.05, METAAL, { m2: 0.06, dicht: true, dichtheid: 5 }),
      ...kast(1.95, 0.0, 1.7, 2.1, 0.32, -1.571, 5, r),
      doos([0.35, 0, 1.35], [1.75, 0.4, 0.8], [0.05, 0.12, 0.1], 0, { dichtheid: 1.4 }),
      ...statief(-1.9, 1.5, 1.7, 0.3), peer(-1.9, 1.8, 1.5, [1, 0.8, 0.5], 0.1), pot(-1.85, -2.1), plant([-1.85, 0.3, -2.1], [0.5, 1.3], blad),
      doos([0.3, 0, -0.5], [1.9, 0.01, 2.2], (l) => (Math.floor((l[2] + 5) * 5) % 2 ? [0.55, 0.52, 0.46] : [0.06, 0.07, 0.1]), 0.06, { dichtheid: 1.4 }),
    ]
    return { maat: [B, H, D], dingen, lampen: [{ p: [-1.9, 1.8, 1.5], r: 0.1, k: 2.4, rgb: warm }, { p: [-0.7, 1.2, -0.7], r: 0.3, k: 0.7, rgb: [0.35, 0.55, 1] }, { p: [1.0, 1.8, -1.9], r: 0.4, k: 0.8, rgb: [0.25, 0.4, 1] }, { p: [0.4, 2.8, -0.4], r: 0.15, k: 1.5, rgb: warm }] }
  },

  laurens() {
    const [B, H, D] = [4.6, 3, 5.4]
    // achtergrondrol die van de muur over de vloer loopt
    const papier = [0.55, 0.53, 0.5]
    const rol = []
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * 1.571
      const b = ((i + 1) / 8) * 1.571
      const R = 0.7
      const [z0, y0] = [-D / 2 + 0.35 + R - R * Math.cos(a), R - R * Math.sin(a) + 0.01]
      const [z1, y1] = [-D / 2 + 0.35 + R - R * Math.cos(b), R - R * Math.sin(b) + 0.01]
      rol.push(doos([0.35, Math.min(y0, y1), (z0 + z1) / 2], [2.5, Math.abs(y1 - y0) + 0.004, Math.abs(z1 - z0) + 0.004], (l, p, s) => (s === 0 || s === 4 ? papier : null), 0, { schil: true, dichtheid: 1.2 }))
    }
    const softbox = (x, y, z, g) => [
      doos([x, y, z], [0.9, 0.9, 0.05], (l, p, s) => (s === 0 ? [1, 0.98, 0.94] : null), g, { licht: true, dichtheid: 2.5 }),
      doos([x - Math.sin(g) * 0.09, y - 0.03, z - Math.cos(g) * 0.09], [0.96, 0.96, 0.14], ZWART, g, { schil: true, dichtheid: 1.6 }),
      buis([x - Math.sin(g) * 0.2, y + 0.45, z - Math.cos(g) * 0.2], [x - Math.sin(g) * 0.2, 0.9, z - Math.cos(g) * 0.2], 0.014, METAAL, { dichtheid: 3 }),
      ...statief(x - Math.sin(g) * 0.2, z - Math.cos(g) * 0.2, 0.95, 0.42),
    ]
    const dingen = [
      ...kamer(B, H, D, { deur: -0.4 }),
      buis([-1.0, 2.75, -D / 2 + 0.3], [1.7, 2.75, -D / 2 + 0.3], 0.05, [0.5, 0.42, 0.3], { dichtheid: 2.5 }),
      doos([0.35, 0.7, -D / 2 + 0.34], [2.5, 2.05, 0.01], papier, 0, { dichtheid: 1.6 }), ...rol,
      doos([0.35, 0.004, -D / 2 + 1.95], [2.5, 0.006, 1.8], papier, 0, { dichtheid: 1.6 }),
      // kruk in het licht
      buis([0.35, 0.62, -1.1], [0.35, 0.67, -1.1], 0.17, HOUT, { dicht: true, dichtheid: 5 }),
      ...[0, 1, 2, 3].map((i) => buis([0.35 + Math.cos(i * 1.571 + 0.6) * 0.11, 0.62, -1.1 + Math.sin(i * 1.571 + 0.6) * 0.11], [0.35 + Math.cos(i * 1.571 + 0.6) * 0.2, 0, -1.1 + Math.sin(i * 1.571 + 0.6) * 0.2], 0.015, HOUT, { dichtheid: 4 })),
      ...softbox(-1.45, 1.35, -0.55, 1.95), ...softbox(1.9, 1.45, -0.35, -1.8),
      ...statief(0.25, 1.25, 1.35), doos([0.25, 1.36, 1.25], [0.15, 0.11, 0.09], ZWART, 0, { dichtheid: 7 }), buis([0.25, 1.415, 1.2], [0.25, 1.415, 1.0], 0.042, ZWART, { m2: 0.05, dicht: true, dichtheid: 7 }),
      // printtafel met proefafdrukken
      ...tafel(-1.6, 1.35, 1.7, 0.75, 1.571),
      ...[0, 1, 2, 3, 4].map((i) => doos([-1.7 + (i % 2) * 0.28, 0.752, 0.72 + i * 0.3], [0.26, 0.004, 0.2], (l) => (Math.abs(l[0]) > 0.115 || Math.abs(l[2]) > 0.085 ? WIT : mix([0.04, 0.04, 0.05], [0.5, 0.48, 0.45], hash(i, Math.floor(l[0] * 16)))), 0.2 * (i - 2), { dichtheid: 5 })),
      ...[0, 1, 2, 3].map((i) => doos([-B / 2 + 0.03, 1.35, -0.2 + i * 0.62], [0.02, 0.62, 0.46], (l, p) => (Math.abs(l[1] - 0.31) > 0.27 || Math.abs(l[2]) > 0.19 ? WIT : mix([0.03, 0.03, 0.035], [0.55, 0.53, 0.5], hash(i + 4, Math.floor(l[1] * 9)))), 0, { dichtheid: 4 })),
    ]
    return { maat: [B, H, D], dingen, avond: [0.13, 0.17, 0.34], lampen: [{ p: [-1.38, 1.8, -0.58], r: 0.4, k: 4.6, rgb: [1, 0.97, 0.92], richting: [0.93, -0.1, -0.37] }, { p: [1.83, 1.9, -0.37], r: 0.4, k: 3.2, rgb: koel, richting: [-0.97, -0.1, -0.23] }, { p: [-1.2, 2.7, 1.4], r: 0.1, k: 1.2, rgb: warm }] }
  },

  'stab-peet'(r) {
    const [B, H, D] = [4.6, 3, 5.4]
    const doek = (x, y, z, b, h, g, zaad, k) => doos([x, y, z], [b, h, 0.03], (l, p, s) => (s > 1 ? HOUT : mix(k[Math.floor(hash(Math.floor(l[0] * (4 + zaad)), Math.floor(l[1] * (3 + zaad)) + zaad) * k.length)], WIT, 0.12 * hash(l[0] * 90, l[1] * 90))), g, { dichtheid: 2.4 })
    const dingen = [
      ...kamer(B, H, D, { deur: 0.38 }),
      ...schouw(-1.0, D),
      // twee werktafels tegenover elkaar
      ...tafel(-0.05, -0.75, 1.9, 0.75, 0, [0.62, 0.58, 0.5]), ...tafel(-0.05, 0.02, 1.9, 0.75, 0, [0.62, 0.58, 0.5]),
      ...stoel(-0.35, -1.35, 3.0, [0.5, 0.33, 0.02]), ...stoel(0.3, 0.65, 0.1, [0.42, 0.04, 0.04]),
      doos([-0.45, 0.75, -0.7], [0.36, 0.02, 0.25], METAAL, 0.1, { dichtheid: 5 }), doos([-0.46, 0.77, -0.58], [0.36, 0.24, 0.01], (l, p, s) => (s === 1 ? [0.5, 0.65, 1] : METAAL), 0.1, { licht: true, dichtheid: 5 }),
      ...Array.from({ length: 9 }, (_, i) => doos([-0.75 + r() * 1.5, 0.75 + 0.001 * i, -0.9 + r() * 1.1], [0.21, 0.004, 0.29], [[0.8, 0.8, 0.76], [0.7, 0.5, 0.05], [0.05, 0.12, 0.6]][i % 3], r() * 3, { dichtheid: 4 })),
      ...Array.from({ length: 7 }, () => { const x = 0.3 + r() * 0.5; const z = -0.8 + r() * 0.9; return buis([x, 0.75, z], [x, 0.85 + r() * 0.08, z], 0.032, [r() * 0.6, r() * 0.35, r() * 0.5], { dicht: true, dichtheid: 6 }) }),
      // doeken tegen de muren
      doek(1.0, 0.75, -D / 2 + 0.08, 0.9, 1.25, 0, 2, [[0.6, 0.12, 0.04], [0.03, 0.08, 0.35], [0.7, 0.5, 0.1], [0.75, 0.7, 0.6]]),
      doek(-B / 2 + 0.12, 0.0, -0.6, 1.3, 1.6, 1.62, 1, [[0.05, 0.2, 0.16], [0.6, 0.55, 0.45], [0.02, 0.05, 0.06]]),
      doek(-B / 2 + 0.24, 0.0, 0.2, 0.9, 1.1, 1.75, 3, [[0.55, 0.05, 0.2], [0.7, 0.4, 0.35], [0.1, 0.02, 0.05]]),
      doek(-1.0, 1.35, -D / 2 + 0.36, 0.8, 0.8, 0, 4, [[0.02, 0.06, 0.6], [0.8, 0.78, 0.72]]),
      ...kast(2.05, -1.0, 1.8, 2.2, 0.35, -1.571, 5, r, [0.5, 0.42, 0.3]),
      doos([1.75, 0, 1.2], [1.6, 0.42, 0.75], [0.33, 0.18, 0.05], -1.571, { dichtheid: 1.4 }), doos([2.05, 0.4, 1.2], [1.6, 0.4, 0.18], [0.33, 0.18, 0.05], -1.571, { dichtheid: 1.4 }),
      ...hanglamp(-0.05, -0.36, H, 1.95), pot(-1.85, 1.6, 0.2, 0.35), plant([-1.85, 0.35, 1.6], [0.6, 1.2], blad), pot(1.35, -2.35, 0.13, 0.22), plant([1.35, 0.22, -2.35], [0.35, 0.5], blad),
    ]
    return { maat: [B, H, D], dingen, lampen: [{ p: [-0.05, 1.93, -0.36], r: 0.08, k: 3.4, rgb: warm }, { p: [1.0, 2.8, -1.4], r: 0.1, k: 1.2, rgb: warm }] }
  },

  // ---------- het toilet ----------
  toilet() {
    const [B, H, D] = [1.7, 3, 2.6]
    const tegel = (p) => {
      const a = Math.abs(p[0]) > B / 2 - 0.02 ? p[2] : p[0]
      const voeg = Math.abs((((a % 0.15) + 0.15) % 0.15) - 0.075) > 0.071 || Math.abs((((p[1] % 0.15) + 0.15) % 0.15) - 0.075) > 0.071
      if (p[1] > 1.65) return pleister(p)
      if (p[1] > 1.5) return [0.02, 0.24, 0.16]
      return voeg ? [0.35, 0.34, 0.32] : mix([0.88, 0.88, 0.85], [0.75, 0.74, 0.68], hash(Math.floor(a / 0.15), Math.floor(p[1] / 0.15)))
    }
    const damier = (p) => ((Math.floor(p[0] / 0.2) + Math.floor(p[2] / 0.2)) & 1 ? [0.8, 0.79, 0.75] : [0.05, 0.05, 0.06])
    const P = [0.92, 0.92, 0.9]
    const dingen = [
      ...kamer(B, H, D, { vloer: damier, muur: tegel, ramen: 0, deur: null, plint: [0.02, 0.24, 0.16] }),
      // de pot
      buis([0, 0, -0.62], [0, 0.36, -0.55], 0.11, P, { m2: 0.19, dichtheid: 5 }),
      bol([0, 0.4, -0.52], [0.2, 0.06, 0.26], (l) => (l[1] > 0.3 && Math.hypot(l[0], l[2]) < 0.62 ? [0.15, 0.35, 0.5] : P), { dichtheid: 6 }),
      doos([0, 0.44, -0.77], [0.38, 0.44, 0.035], P, 0, { dichtheid: 5 }),
      doos([0, 0.4, -0.98], [0.42, 0.38, 0.19], P, 0, { dichtheid: 4 }), bol([0, 0.8, -0.98], [0.03, 0.015, 0.03], METAAL, { dichtheid: 20 }),
      // wc-rol
      buis([-0.72, 0.72, -0.5], [-0.72, 0.72, -0.38], 0.055, P, { dicht: true, dichtheid: 9 }), doos([-0.672, 0.5, -0.44], [0.004, 0.22, 0.1], P, 0, { dichtheid: 7 }),
      // lavabo, spiegel, boiler en leidingen zoals op de foto's
      bol([0.62, 0.86, 0.25], [0.21, 0.09, 0.25], (l) => (l[1] > 0.45 ? [0.6, 0.6, 0.58] : P), { dichtheid: 5 }), buis([0.72, 0, 0.25], [0.72, 0.8, 0.25], 0.03, METAAL, { dichtheid: 4 }),
      buis([0.76, 0.98, 0.25], [0.6, 1.02, 0.25], 0.014, METAAL, { dichtheid: 8 }),
      doos([0.83, 1.15, 0.25], [0.02, 0.62, 0.45], (l) => (Math.abs(l[2]) > 0.2 || Math.abs(l[1] - 0.31) > 0.28 ? METAAL : [0.3, 0.38, 0.45]), 0, { dichtheid: 4 }),
      buis([0.55, 2.05, -0.85], [0.55, 2.8, -0.85], 0.23, [0.88, 0.85, 0.76], { dicht: true, dichtheid: 2.5 }),
      ...[0, 1, 2].map((i) => buis([0.4 + i * 0.12, 0.1, -1.25], [0.4 + i * 0.12, 2.1, -1.25], 0.013, [0.6, 0.55, 0.48], { dichtheid: 4 })),
      doos([-0.62, 0, -1.1], [0.2, 0.3, 0.2], [0.02, 0.09, 0.5], 0.3, { dichtheid: 4 }),
      buis([0, H - 0.1, 0], [0, H, 0], 0.015, ZWART, { dichtheid: 3 }), peer(0, H - 0.18, 0, [1, 0.9, 0.7], 0.07),
    ]
    return { maat: [B, H, D], dingen, punten: 130000, avond: [0.1, 0.1, 0.12], lampen: [{ p: [0, H - 0.2, 0], r: 0.08, k: 4.4, rgb: [1, 0.88, 0.66] }] }
  },

  // ---------- gelijkvloers ----------
  inkom() {
    const [B, H, D] = [14.2, 3, 5]
    const cement = (p) => {
      const [a, b] = [Math.floor(p[0] / 0.2), Math.floor(p[2] / 0.2)]
      const [u, v] = [p[0] / 0.2 - a - 0.5, p[2] / 0.2 - b - 0.5]
      const ster = Math.abs(u) + Math.abs(v)
      return ster < 0.3 ? [0.03, 0.09, 0.42] : ster > 0.52 ? [0.42, 0.13, 0.1] : [0.7, 0.66, 0.56]
    }
    const lambris = (p) => (p[1] < 1.15 ? (Math.abs((((p[0] + p[2]) % 0.9) + 0.9) % 0.9 - 0.45) > 0.38 || p[1] > 1.08 || p[1] < 0.2 ? LIJST : [0.5, 0.35, 0.3]) : pleister(p))
    const dingen = [...kamer(B, H, D, { vloer: cement, muur: lambris, ramen: 0, deur: null })]
    // trap naar het eerste verdiep
    for (let i = 0; i < 15; i++) dingen.push(doos([-5.6 + i * 0.29, 0, -1.75], [0.3, (i + 1) * 0.2, 1.3], (l, p, s) => (s === 4 ? (Math.abs(l[2]) < 0.42 ? [0.05, 0.1, 0.5] : [0.3, 0.09, 0.08]) : [0.55, 0.42, 0.36]), 0, { dichtheid: 1.1 }))
    for (let i = 0; i < 15; i += 1) dingen.push(buis([-5.6 + i * 0.29, (i + 1) * 0.2, -1.12], [-5.6 + i * 0.29, Math.min(H, (i + 1) * 0.2 + 0.85), -1.12], 0.01, ZWART, { dichtheid: 3 }))
    dingen.push(buis([-5.6, 1.05, -1.12], [-2.75, 2.99, -1.12], 0.028, HOUT, { dichtheid: 3 }))
    // voordeur in de achterwand, met bovenlicht
    dingen.push(doos([1.2, 0, -D / 2 + 0.05], [1.9, 2.8, 0.1], (l, p, s) => { const a = Math.abs(l[0]); const ruit = l[1] > 1.1 && l[1] < 2.05 && a > 0.12 && a < 0.62; const boven = l[1] > 2.3 && l[1] < 2.62 && a < 0.72; return a > 0.82 || l[1] > 2.7 ? LIJST : ruit || boven ? [0.35, 0.45, 0.75] : Math.abs(a - 0.02) < 0.02 ? ZWART : BLAUW }, 0, { dichtheid: 2.4 }))
    // brievenbussen
    for (let i = 0; i < 6; i++) dingen.push(doos([3.2 + (i % 3) * 0.36, 1.2 + Math.floor(i / 3) * 0.32, -D / 2 + 0.09], [0.34, 0.3, 0.16], (l, p, s) => (s === 0 && Math.abs(l[1] - 0.22) < 0.015 && Math.abs(l[0]) < 0.11 ? ZWART : [0.04, 0.11, 0.6]), 0, { dichtheid: 4 }))
    // fietsen
    const wiel = (x, y, z, g, m) => Array.from({ length: 14 }, (_, i) => { const a = (i / 14) * 6.2832; const b = ((i + 1) / 14) * 6.2832; const q = (h) => [x + Math.cos(g) * Math.cos(h) * m, y + Math.sin(h) * m, z - Math.sin(g) * Math.cos(h) * m]; return buis(q(a), q(b), 0.018, ZWART, { dichtheid: 5 }) })
    for (const [x, z, g, k] of [[4.6, -1.0, 0.25, [0.6, 0.05, 0.04]], [5.2, -0.35, 0.32, [0.05, 0.3, 0.2]]]) {
      const op = (a, y) => [x + Math.cos(g) * a, y, z - Math.sin(g) * a]
      dingen.push(...wiel(...op(-0.52, 0.34), g, 0.33), ...wiel(...op(0.52, 0.34), g, 0.33))
      for (const [a, b] of [[[-0.52, 0.34], [-0.08, 0.3]], [[-0.08, 0.3], [0.36, 0.74]], [[-0.18, 0.78], [0.38, 0.78]], [[-0.08, 0.3], [-0.2, 0.92]], [[-0.52, 0.34], [-0.18, 0.78]], [[0.52, 0.34], [0.36, 0.98]]]) dingen.push(buis(op(...a), op(...b), 0.018, k, { dichtheid: 7 }))
      dingen.push(doos([op(-0.2, 0)[0], 0.92, op(-0.2, 0)[2]], [0.24, 0.05, 0.13], ZWART, g, { dichtheid: 9 }))
    }
    dingen.push(pot(-0.3, -2.0, 0.24, 0.42, [0.4, 0.4, 0.4]), plant([-0.3, 0.42, -2.0], [0.75, 1.5], blad, { n: 34 }), pot(6.1, -2.0, 0.2, 0.36), plant([6.1, 0.36, -2.0], [0.55, 1.2], blad))
    dingen.push(...hanglamp(1.2, -0.6, H, 2.25), ...hanglamp(-3.4, 0.3, H, 2.25), ...hanglamp(4.8, -0.6, H, 2.25))
    return { maat: [B, H, D], dingen, punten: 300000, avond: [0.16, 0.2, 0.4], lampen: [[1.2, -0.6], [-3.4, 0.3], [4.8, -0.6]].map(([x, z]) => ({ p: [x, 2.22, z], r: 0.08, k: 3.4, rgb: warm })) }
  },
}
