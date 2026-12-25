import inhoud from 'virtual:inhoud'
import { Wereld } from './wereld/wereld.js'
import { maakPaneel } from './ui/paneel.js'
import { maakKijker } from './ui/kijker.js'

// alle bestanden uit content/ krijgen hier hun uiteindelijke webadres
const urls = import.meta.glob(['/content/gevel.bin', '/content/ruimtes/**/*.{bin,jpg,jpeg,png,webp,avif,gif,mp4,webm,mp3,m4a,ogg,JPG,JPEG,PNG,MP4,MP3}'], { eager: true, query: '?url', import: 'default' })
// elk bestand in eieren/ is een easter egg
const eieren = import.meta.glob('/eieren/*.js', { eager: true, import: 'default' })

const $ = (s) => document.querySelector(s)
const naam = document.title
const voor = $('#voor')
const buiten = $('#buiten')
const hint = $('#hint')
let wereld = null

// overal waar je kan staan: de ruimtes, en in de gangen de verdiepen
const plekken = { ...inhoud.ruimtes }
for (const g of inhoud.gebouw.gangen) plekken[g.id] = { id: g.id, naam: g.naam, wat: g.ruimtes.map((id) => inhoud.ruimtes[id].naam).join(', '), tekst: '', links: [], werk: [], gang: true, ruimtes: g.ruimtes }

const kijker = maakKijker($('#kijker'), urls)
const paneel = maakPaneel($('#paneel'), { inhoud, plekken, urls, open: kijker, opVouw: () => wereld?.maten() })

// ---------- plattegrondje op de knop naar buiten ----------
$('#plan').innerHTML = inhoud.gebouw.verdiepingen
  .map((v) => `<i>${v.ruimtes.filter((id) => inhoud.ruimtes[id]).map((id) => `<u data-id="${id}" style="flex:${inhoud.ruimtes[id].scan?.maat[0] || 1}"></u>`).join('')}</i>`)
  .join('')

// ---------- het vrije stuk scherm waar de 3D-wereld in past ----------
function vak(stand) {
  const W = innerWidth
  const H = innerHeight
  if (stand === 'binnen') return paneel.smal ? { x: 0, y: 0, b: W, h: H - 92 } : { x: 0, y: 0, b: W - $('#paneel').offsetWidth, h: H }
  const r = voor.getBoundingClientRect()
  if (paneel.smal) return { x: 6, y: 14, b: W - 12, h: Math.max(160, r.top - 26) }
  const l = r.right + 12
  return { x: l, y: 22, b: W - l - 28, h: H - 44 }
}

// ---------- aanwijzingen, één keer ----------
const KEN = 'frontal-stappen'
let gezien = false
try { gezien = Boolean(localStorage.getItem(KEN)) } catch { /* privévenster */ }
function toonHint() {
  if (gezien || !wereld) return
  hint.textContent = matchMedia('(pointer: coarse)').matches ? 'Sleep om rond te kijken. Tik om ergens naartoe te stappen, ook door de muur.' : 'Sleep om rond te kijken. Klik of gebruik de pijltjes om te stappen, ook door de muur.'
  hint.hidden = false
}
function gestapt() {
  if (hint.hidden) return
  gezien = true
  try { localStorage.setItem(KEN, '1') } catch { /* privévenster */ }
  setTimeout(() => (hint.hidden = true), 1200)
}

// ---------- routes: #/paulo ----------
let nu = null
function route() {
  let id = decodeURIComponent(location.hash.replace(/^#\/?/, ''))
  if (!plekken[id]) id = null
  if (id === nu) return
  const was = nu
  nu = id
  document.body.dataset.stand = id ? 'binnen' : 'buiten'
  voor.inert = Boolean(id)
  buiten.hidden = !id
  document.title = id ? `${plekken[id].naam}, ${naam}` : naam
  for (const u of document.querySelectorAll('#plan u')) u.classList.toggle('hier', u.dataset.id === id || Boolean(plekken[id]?.ruimtes?.includes(u.dataset.id)))
  if (id) {
    if (was) paneel.wissel(id)
    else paneel.toon(id)
    toonHint()
  } else {
    paneel.verberg()
    hint.hidden = true
    if (was) document.querySelector(`[data-ruimte="${was}"]`)?.focus({ preventScroll: true })
  }
  if (wereld && wereld.plek !== id) wereld.ga(id)
}
addEventListener('hashchange', route)
// Binnen de site springen we zelf, zonder dat de browser navigeert: op een
// http-adres (lokaal testen op iPad of iPhone) herlaadt WebKit anders bij elke
// sprong de hele pagina, en begint je reis weer buiten. bugs.webkit.org/329136
function naar(id) {
  const adres = `#/${id || ''}`
  if (location.hash !== adres) history.pushState(null, '', adres)
  route()
}
addEventListener('click', (e) => {
  const a = e.target.closest?.('a[href^="#/"]')
  if (!a || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
  e.preventDefault()
  naar(a.getAttribute('href').slice(2))
})
const naarBuiten = () => naar(null)
buiten.addEventListener('click', naarBuiten)
addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && nu && !$('#kijker').open) naarBuiten()
})

// ---------- de lijst en het gebouw wijzen naar elkaar ----------
const bellen = [...document.querySelectorAll('#bellen a')]
for (const a of bellen) {
  a.addEventListener('pointerenter', (e) => e.pointerType === 'mouse' && wereld?.wijs(a.dataset.ruimte))
  a.addEventListener('pointerleave', () => wereld?.wijs(null))
  a.addEventListener('focus', () => a.matches(':focus-visible') && wereld?.wijs(a.dataset.ruimte))
  a.addEventListener('blur', () => wereld?.wijs(null))
}

// ---------- start ----------
let logoTeller = 0
let logoTijd = 0
const logoEieren = []
try {
  wereld = new Wereld($('#wereld'), inhoud, urls, {
    vak,
    kies: naar,
    wijs: (id) => bellen.forEach((a) => a.classList.toggle('aan', a.dataset.ruimte === id)),
    wissel: (id) => history.replaceState(null, '', `#/${id}`) ?? route(),
    werk: (id, w) => kijker(inhoud.ruimtes[id], inhoud.ruimtes[id].werk.indexOf(w)),
    gestapt,
    opLogo() {
      logoTeller = performance.now() - logoTijd < 1200 ? logoTeller + 1 : 1
      logoTijd = performance.now()
      for (const e of logoEieren) if (logoTeller === e.keer) e.doe()
    },
  })
  // wat een easter egg kan gebruiken, naast alles van de wereld zelf
  let getypt = ''
  const woorden = []
  addEventListener('keydown', (e) => {
    if (e.key.length !== 1) return
    getypt = (getypt + e.key.toLowerCase()).slice(-24)
    for (const w of woorden) if (getypt.endsWith(w.woord)) w.doe()
  })
  wereld.bijTypen = (woord, doe) => woorden.push({ woord, doe })
  wereld.bijLogo = (keer, doe) => logoEieren.push({ keer, doe })
  wereld.bijKlik = (ruimte, plek, doe) => wereld.klikken.push({ ruimte, plek, doe })
  wereld.bijBeeld = (doe) => wereld.perBeeld.push(doe)
  for (const [pad, ei] of Object.entries(eieren)) {
    try { ei.start(wereld) } catch (e) { console.warn(`Easter egg ${pad} werkt niet`, e) }
  }
  wereld.start()
} catch (e) {
  console.warn('Geen 3D op dit toestel', e)
  wereld = null
  document.body.classList.add('geen3d')
}
route()
document.fonts?.ready.then(() => wereld?.maten())

if (import.meta.env.DEV) {
  window.wereld = wereld
  if (new URLSearchParams(location.search).has('stel')) import('./ui/stel.js').then((m) => m.default(wereld))
}
