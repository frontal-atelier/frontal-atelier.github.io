// Afstelpaneel voor scans, alleen tijdens `npm run dev`.
// Open http://localhost:5173/?stel#/laurens en schuif tot het klopt.
import { stel } from '../wereld/gebouw.js'

const KNOPPEN = [
  ['draai', 'Draaien (graden)', -180, 180, 0.5],
  ['schaal', 'Schaal', 0.5, 2, 0.01],
  ['x', 'Links / rechts (m)', -3, 3, 0.02],
  ['y', 'Omlaag / omhoog (m)', -1.5, 1.5, 0.01],
  ['z', 'Achter / voor (m)', -3, 3, 0.02],
  ['licht', 'Licht', 0.3, 4, 0.05],
  ['snij', 'Voorkant wegsnijden (m)', 0, 3, 0.05],
]

export default function start(wereld) {
  const el = document.createElement('form')
  el.style.cssText = 'position:fixed;z-index:9;left:16px;bottom:16px;width:300px;padding:14px;background:#0a0a0a;font-size:14px;display:grid;gap:8px'
  document.body.append(el)
  let k = null
  let w = {}
  const teken = () => {
    k = wereld.actief
    if (!k) return (el.innerHTML = '<p>Stap een ruimte binnen om ze af te stellen.</p>')
    const s = k.info.stel
    w = { draai: s.draai || 0, schaal: s.schaal ?? 1, x: s.schuif?.[0] || 0, y: s.schuif?.[1] || 0, z: s.schuif?.[2] || 0, licht: s.licht ?? 1, snij: +(k.d / 2 - k.snij).toFixed(2) }
    el.innerHTML = `<b>${k.info.naam} afstellen</b>${KNOPPEN.map(([n, t, a, b, st]) => `<label>${t} <output>${w[n]}</output><input name="${n}" type="range" min="${a}" max="${b}" step="${st}" value="${w[n]}" style="width:100%"></label>`).join('')}<p>Plak dit in content/ruimtes/${k.id}/profiel.md, tussen de streepjes:</p><textarea readonly rows="6" style="font:13px monospace;width:100%"></textarea>`
    schrijf()
  }
  const schrijf = () => {
    const uit = { draai: w.draai, schaal: w.schaal, schuif: [w.x, w.y, w.z], licht: w.licht, snij: w.snij }
    stel(k, uit)
    Object.assign(k.info.stel, uit)
    el.querySelector('textarea').value = `scan:\n  draai: ${w.draai}\n  schaal: ${w.schaal}\n  schuif: [${w.x}, ${w.y}, ${w.z}]\n  licht: ${w.licht}\n  snij: ${w.snij}`
    wereld.wek()
  }
  el.addEventListener('input', (e) => {
    if (!(e.target.name in w)) return
    w[e.target.name] = +e.target.value
    e.target.previousElementSibling.textContent = e.target.value
    schrijf()
  })
  setInterval(() => wereld.actief !== k && teken(), 400)
  teken()
}
