// Zet de ruimtes op hun echte plaats in het gebouw, met de gevel ervoor en het logo
// op het dak. De plaatsen staan in content/gebouw.yml.
import * as THREE from 'three'
import { Wolk, wolkVan } from './punten.js'
import logoUrl from '../logo.svg?url'

export function bouw(inhoud, urls, kwaliteit) {
  const groep = new THREE.Group()
  const { gebouw } = inhoud
  const kamers = {}
  for (const v of gebouw.verdiepingen)
    for (const id of v.ruimtes) {
      const info = inhoud.ruimtes[id]
      const p = gebouw.plaatsen?.[id]
      if (!info?.scan || !p) continue
      const [[x0, x1], [y0, y1], [z0, z1]] = [p.x, p.y, p.z]
      const wolk = new Wolk(info.scan, { url: urls[info.scan.pad], max: kwaliteit.binnen })
      const k = { id, info, verdiep: v, x0, x1, y: y0, h: y1 - y0, z0, z1, b: x1 - x0, d: z1 - z0, mx: (x0 + x1) / 2, mz: (z0 + z1) / 2, sta: p.sta, kijk: p.kijk ?? 0, kantel: p.kantel ?? -6, gang: p.gang === true || p.gang === 'ja', ver: p.ver ?? 0, niet: p.niet, wolk }
      wolk.obj.position.set(k.mx, y0, k.mz)
      wolk.u.uVlak.value = -k.mz
      stel(k, info.stel)
      groep.add(wolk.obj)
      kamers[id] = k
    }
  const [B, H] = gebouw.gevel.maat
  const gevel = new Wolk(gebouw.gevel, { url: urls[gebouw.gevel.pad], max: kwaliteit.gevel, stof: 0.012 })
  groep.add(gevel.obj)
  return { groep, kamers, gevel, B, H, dak: H }
}

/** Fijnregeling van een scan uit profiel.md: draai, schaal, schuif en licht. */
export function stel(k, s = {}) {
  const m = k.wolk.u.uScan.value
  const g = s.schaal ?? 1
  m.compose(new THREE.Vector3(...(s.schuif || [0, 0, 0])), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), ((s.draai || 0) * Math.PI) / 180), new THREE.Vector3(g, g, g))
  k.wolk.u.uLicht.value = s.licht ?? 1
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
  const breed = g.B * 0.92
  const m = breed / W
  const p = []
  const doel = Math.round(52000 * dicht)
  for (let i = 0; p.length < doel * 6 && i < doel * 9; i++) {
    const u = Math.random() * W
    const v = Math.random() * H
    if (px[(Math.floor(v) * W + Math.floor(u)) * 4 + 3] < 128) continue
    const diep = Math.random() < 0.72 ? 0 : -Math.random() * 0.35
    const w = diep === 0 ? 1 : 0.55
    p.push((u - W / 2) * m, (H - v) * m, diep, w * 0.8, w * 0.92, w)
  }
  const wolk = wolkVan(p)
  wolk.breed = breed
  wolk.hoog = H * m
  wolk.obj.position.set(0, g.dak + 0.35, -0.4)
  return wolk
}
