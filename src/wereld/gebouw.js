// Zet de ruimtes op hun plaats en tekent wat ertussen zit: vloerplaten, muren,
// stoep en het logo op het dak. Past zich vanzelf aan aan de maten van de scans.
import * as THREE from 'three'
import { Wolk, wolkVan } from './punten.js'
import logoUrl from '../logo.svg?url'

const MUUR = 0.2 // minimale dikte tussen twee ruimtes
const PLAAT = 0.34 // dikte van een vloerplaat
const INKT = [0.012, 0.024, 0.16]

export function bouw(inhoud, urls, kwaliteit) {
  const groep = new THREE.Group()
  const lagen = inhoud.gebouw.verdiepingen.map((v) => ({ ...v, ruimtes: v.ruimtes.map((id) => inhoud.ruimtes[id]).filter((r) => r?.scan) })).filter((v) => v.ruimtes.length)
  const breed = (v) => v.ruimtes.reduce((s, r) => s + r.scan.maat[0], 0)
  const B = Math.max(...lagen.map((v) => breed(v) + MUUR * (v.ruimtes.length - 1)))
  const kamers = {}
  let y = 0
  for (const v of [...lagen].reverse()) {
    const hoog = Math.max(...v.ruimtes.map((r) => r.scan.maat[1]))
    const gat = v.ruimtes.length > 1 ? (B - breed(v)) / (v.ruimtes.length - 1) : 0
    let x = v.ruimtes.length > 1 ? -B / 2 : -breed(v) / 2
    v.y = y
    v.hoog = hoog
    v.kamers = []
    for (const r of v.ruimtes) {
      const [b, h, d] = r.scan.maat
      const wolk = new Wolk(r.scan, { url: urls[r.scan.pad], max: kwaliteit.binnen, rand: 0.12 })
      const k = { id: r.id, info: r, verdiep: v, b, h, d, x0: x, x1: x + b, mx: x + b / 2, y, voor: 0, mz: -d / 2, wolk, snij: d / 2 - (r.stel.snij ?? (r.schets ? 0.02 : 0.5)) }
      wolk.obj.position.set(k.mx, y, k.mz)
      stel(k, r.stel)
      groep.add(wolk.obj)
      kamers[r.id] = k
      v.kamers.push(k)
      x += b + gat
    }
    y += hoog + PLAAT
  }
  const H = y - PLAAT
  return { groep, kamers, lagen, B, H, dak: H + PLAAT }
}

/** Fijnregeling van een scan uit profiel.md: draai, schaal, schuif en licht. */
export function stel(k, s = {}) {
  const m = k.wolk.u.uScan.value
  const g = s.schaal ?? 1
  m.compose(new THREE.Vector3(...(s.schuif || [0, 0, 0])), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), ((s.draai || 0) * Math.PI) / 180), new THREE.Vector3(g, g, g))
  k.wolk.u.uLicht.value = s.licht ?? 1
  if (s.snij != null) k.snij = k.d / 2 - s.snij
}

export function maakSchil(g) {
  const p = []
  const r = Math.random
  const vlak = (x0, x1, y0, y1, z0, z1, kleur, dicht) => {
    const [a, b, c] = [x1 - x0, y1 - y0, z1 - z0]
    const n = Math.round((a * b + a * c * 0.5 + b * c * 0.5) * dicht)
    for (let i = 0; i < n; i++) {
      const f = r()
      const z = f < 0.62 ? z1 : z0 + r() * c
      p.push(x0 + r() * a, y0 + r() * b, z, ...kleur)
    }
  }
  const D = Math.max(...Object.values(g.kamers).map((k) => k.d))
  const X = g.B / 2 + 0.3
  // doorsnede: alles wat doorgezaagd is, is massief donker
  for (const v of g.lagen) {
    vlak(-X, X, v.y + v.hoog, v.y + v.hoog + PLAAT, -0.3, 0.02, INKT, 1500)
    let x = -X
    for (const k of v.kamers) {
      vlak(x, k.x0, v.y, v.y + v.hoog, -0.3, 0.02, INKT, 1500)
      if (k.h < v.hoog - 0.02) vlak(k.x0, k.x1, v.y + k.h, v.y + v.hoog, -0.3, 0.02, INKT, 1500)
      x = k.x1
    }
    vlak(x, X, v.y, v.y + v.hoog, -0.3, 0.02, INKT, 1500)
  }
  vlak(-X - 30, X + 30, -0.16, 0, -0.3, 0.02, INKT, 1500) // grondlijn
  for (let i = 0; i < 16000; i++) p.push((r() - 0.5) * (g.B + 8), -0.02, 0.1 + r() * 3.2, 0.1, 0.22, 0.78) // stoep
  for (let i = 0; i < 26000; i++) p.push((r() - 0.5) * 2 * X, g.dak, -r() * D, 0.08, 0.17, 0.66) // dak
  return wolkVan(p)
}

/** Het logo als lichtreclame op het dak, uit punten. */
export async function maakLogo(g, dicht = 1) {
  const img = new Image()
  img.src = logoUrl
  await img.decode()
  const W = 1000
  const H = Math.round((W * img.naturalHeight) / img.naturalWidth) || 332
  const c = document.createElement('canvas')
  c.width = W
  c.height = H
  const x = c.getContext('2d', { willReadFrequently: true })
  x.drawImage(img, 0, 0, W, H)
  const px = x.getImageData(0, 0, W, H).data
  const breed = g.B * 0.8
  const m = breed / W
  const p = []
  const doel = Math.round(52000 * dicht)
  for (let i = 0; p.length < doel * 6 && i < doel * 9; i++) {
    const u = Math.random() * W
    const v = Math.random() * H
    if (px[(Math.floor(v) * W + Math.floor(u)) * 4 + 3] < 128) continue
    const diep = Math.random() < 0.72 ? 0 : -Math.random() * 0.35
    const w = diep === 0 ? 1 : 0.55
    p.push((u - W / 2) * m, (H - v) * m, diep, w, w, 1)
  }
  const wolk = wolkVan(p)
  wolk.breed = breed
  wolk.hoog = H * m
  wolk.obj.position.set(0, g.dak + 0.12, -0.4)
  return wolk
}
