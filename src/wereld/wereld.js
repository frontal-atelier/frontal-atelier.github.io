// De 3D-wereld: tekenen, kijken, stappen, tikken. Weet niets van de pagina errond;
// die luistert via `op.kies`, `op.wissel`, `op.werk` en `op.wijs`.
import * as THREE from 'three'
import { bouw, maakLogo } from './gebouw.js'
import { glij, mengHoek, mengPose, poseVan, zetCamera, zacht } from './camera.js'
import { Pad, opRoute } from './pad.js'
import { hangOp } from './werken.js'
import { Licht } from './licht.js'
import { ADEM, LOOP, TIJD, VINGER, WOLKEN } from './punten.js'

const OOG = 1.5
const graad = Math.PI / 180
const klem = (v, a, b) => Math.max(a, Math.min(b, v))
const VLUCHT = 2600 // ms van buiten naar binnen, of omgekeerd
// hoe ver de punten onderweg uiteengaan (0 = niet), hoeveel ms ze nodig hebben om weer
// samen te vallen, en hoeveel ms voor je aankomt dat al begint
const LOS = { teVoet: 0.5, vlucht: 0.85, vallen: 1500, vroeger: 500 }
/** Onderweg komen de punten los; bij aankomst zijn ze dat nog voor een deel (rest). */
const losKomen = (t, rest) => (t < 0.5 ? Math.sin(Math.PI * t) ** 1.5 : 1 - (1 - rest) * zacht(t * 2 - 1))
// hoe levend alles is; zet een getal op 0 om iets uit te schakelen
const LEVEN = {
  vinger: 1, // punten wijken uit voor je vinger of muis
  kielzog: 1, // en voor je pad als je stapt
  uitloop: 0.14, // seconden dat kijken nog uitglijdt nadat je loslaat
  adem: 0.006, // meter dat de muren traag bewegen, binnen
  ademBuiten: 0.03, // en buiten, waar je veel verder staat
  wolken: 0.28, // hoeveel het licht op en neer gaat
  lamp: 0.6, // hoe warm er buiten af en toe een raam oplicht
}
const RUSTIG = matchMedia('(prefers-reduced-motion: reduce)')

export class Wereld {
  constructor(canvas, inhoud, urls, op) {
    this.canvas = canvas
    this.op = op
    this.urls = urls
    const telefoon = matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 820
    this.kwaliteit = telefoon ? { gevel: 130000, buiten: 24000, binnen: 260000, buur: 60000, dpr: 2, rust: 45 } : { gevel: 600000, buiten: 70000, binnen: 900000, buur: 300000, dpr: 2, rust: 30 }
    this.felheid = telefoon || innerWidth < 700 ? 0.78 : 1 // op een klein scherm staan de punten dichter op elkaar
    this.r = new THREE.WebGLRenderer({ canvas, alpha: false, antialias: false, powerPreference: 'high-performance' })
    this.r.setClearColor(0, 1)
    this.licht = new Licht(this.r)
    this.scene = new THREE.Scene()
    this.cam = new THREE.PerspectiveCamera()
    Object.assign(this, bouw(inhoud, urls, this.kwaliteit)) // groep, kamers, gevel, B, H, dak
    this.scene.add(this.groep)
    this.pad = new Pad(inhoud.gebouw.pad)
    this.deur = inhoud.gebouw.deur
    if (this.deur) this.gevel.u.uDeur.value.set(...this.deur.x, this.deur.hoog, 0)
    this.binnen = 0 // 0 = buiten, 1 = binnen
    this.actief = null // de ruimte (of de gang) waar je staat
    this.plek = null // wat er dan in beeld staat: een ruimte, of in de gang het verdiep
    this.gangen = inhoud.gebouw.gangen
    this.gang = Object.values(this.kamers).find((k) => k.gang)
    this.wijst = null
    this.bez = { x: 0, y: OOG, z: 0, yaw: 0, pitch: 0 }
    this.draai = { yaw: 0, pitch: 0, doelYaw: 0, doelPitch: 0, los: 0 }
    this.vaart = { v: 0, o: 0, d: 0 } // hoe hard je nu stapt en draait, 0 tot 1
    this.sleep = { yaw: 0, pitch: 0 } // hoe hard je blik nog uitglijdt, radialen per seconde
    this.hand = { x: 0, y: 0, doelX: 0, doelY: 0, kracht: 0 }
    this.vak = { x: 0, y: 0, b: 1, h: 1 }
    this.doelVak = null
    this.tweens = new Set()
    this.toetsen = new Set()
    this.klikken = [] // easter eggs: { ruimte, plek, doe }
    this.perBeeld = [] // easter eggs die elk beeld iets doen
    this.wakker = 0
    this.zuinig = 1
    this.ring = new THREE.Mesh(new THREE.RingGeometry(0.11, 0.15, 40), new THREE.MeshBasicMaterial({ color: 0x9fc4ff, transparent: true, depthTest: false }))
    this.ring.rotation.x = -Math.PI / 2
    this.ring.visible = false
    this.ring.renderOrder = 5
    this.scene.add(this.ring)
    this.#luister()
    this.maten()
    this.tick = this.tick.bind(this)
    requestAnimationFrame(this.tick)
  }

  async start() {
    maakLogo(this, this.kwaliteit.buiten > 50000 ? 1 : 0.5).then((l) => {
      this.logo = l
      this.groep.add(l.obj)
      this.maten()
      this.#opbouw(l, 500)
      this.op.logo?.()
    })
    const komt = (w, n, wacht) => {
      let op = false
      w.laad(n, () => {
        if (!op) this.#opbouw(w, wacht)
        op = true
        this.wek()
      })
      return w.wacht
    }
    const g = komt(this.gevel, this.kwaliteit.gevel, 0)
    // van onder naar boven
    const rij = Object.values(this.kamers).sort((a, b) => a.y - b.y)
    await Promise.all([g, ...rij.map((k, i) => komt(k.wolk, this.kwaliteit.buiten, 300 + i * 90))])
  }

  #opbouw(wolk, wacht) {
    if (RUSTIG.matches) {
      wolk.u.uBouw.value = 1
      return this.wek()
    }
    this.animeer(1900, (t) => (wolk.u.uBouw.value = t), { wacht })
  }

  // ---------- tijd ----------
  wek(ms = 250) {
    this.wakker = Math.max(this.wakker, performance.now() + ms)
  }

  /** Voert doe(t) uit met t van 0 naar 1. Geeft een belofte terug. */
  animeer(ms, doe, { wacht = 0, sleutel = null } = {}) {
    if (sleutel) for (const t of this.tweens) if (t.sleutel === sleutel) this.tweens.delete(t)
    return new Promise((klaar) => this.tweens.add({ tijd: null, wacht, ms: Math.max(1, ms), doe, klaar, sleutel }))
  }

  // ---------- beeldvlak ----------
  maten(ms = 420) {
    const W = (this.W = innerWidth)
    const H = (this.Hs = innerHeight)
    const dpr = Math.min(devicePixelRatio || 1, this.kwaliteit.dpr)
    const scherm = `${W} ${H} ${dpr}`
    if (scherm !== this.scherm) {
      // enkel als het scherm echt verandert: een nieuw beeldvlak kost een hapering
      this.scherm = scherm
      this.r.setPixelRatio(dpr)
      this.r.setSize(W, H, false)
      this.licht.maat(this.canvas.width, this.canvas.height, dpr)
    }
    const v = this.op.vak(this.actief ? 'binnen' : 'buiten')
    this.doelVak = v
    if (this.vak.b <= 1) this.vak = { ...v }
    else {
      const van = { ...this.vak }
      this.animeer(RUSTIG.matches ? 1 : ms, (t) => {
        const e = ms > 1000 ? glij(t) : 1 - (1 - t) ** 3
        for (const k of ['x', 'y', 'b', 'h']) this.vak[k] = van[k] + (this.doelVak[k] - van[k]) * e
      }, { sleutel: 'vak' })
    }
    this.wek(500)
  }

  #buitenPose() {
    const v = this.actief || this.overgang ? this.op.vak('buiten') : this.vak
    const top = this.logo ? this.logo.hoog + 0.6 : this.B * 0.3
    const pas = ((this.B / 2 + 0.55) / v.b) * v.h // de gevel vult de breedte
    // op een smal scherm kijk je naar de onderste verdiepingen, daar gebeurt het
    const smal = v.b / v.h < 0.95 && v.b < 700
    const heel = Math.max((this.dak + top + 0.8) / 2, pas)
    const h = smal ? Math.min(heel, Math.max(6.1, pas)) : heel
    return { f: [0, h - 0.8, -1.5], h, t: Math.tan(7 * graad), yaw: this.draai.yaw, pitch: this.draai.pitch }
  }
  #hoek() {
    // smal scherm: hogere openingshoek, zodat je genoeg van de ruimte ziet
    const a = this.vak.b / this.vak.h
    return Math.tan(klem(47 - a * 11, 30, 42) * graad)
  }

  // ---------- binnen en buiten ----------
  async ga(id, { meteen = false } = {}) {
    const laag = this.gangen.find((g) => g.id === id)
    const k = laag ? this.gang : id ? this.kamers[id] : null
    if ((k ? id : null) === this.plek && !this.overgang) return
    const beurt = (this.beurt = (this.beurt || 0) + 1)
    const vorige = this.actief
    const van = (this.pose ??= this.#buitenPose())
    const vanBinnen = this.binnen
    for (const t of this.tweens) if (t.sleutel === 'los') this.tweens.delete(t)
    this.route = null
    this.#stil()
    this.ring.visible = false
    this.actief = k
    this.plek = k ? id : null
    this.overgang = true
    this.wijs(null)
    if (vorige && vorige !== k) vorige.werk?.verberg()
    if (k) this.#haal(k)
    const teVoet = k && vanBinnen > 0.95 && !RUSTIG.matches
    this.maten(teVoet ? 420 : VLUCHT)
    const doelB = k && this.#ingang(k, laag)
    // de punten komen los terwijl je vertrekt, en vallen al samen terwijl je nog aankomt
    const los = this.uiteen || 0
    let valt = false
    const zweef = (t, duur, top, rest) => {
      if (valt || RUSTIG.matches) return
      this.uiteen = Math.max(los * (1 - t * 4), top * losKomen(t, rest))
      if ((1 - t) * duur > LOS.vroeger) return
      valt = true
      const hoog = this.uiteen
      this.animeer(LOS.vallen, (v) => (this.uiteen = hoog * (1 - glij(v ** 0.75))), { sleutel: 'los' })
    }
    this.tocht = null
    const klaar = () => {
      if (beurt !== this.beurt) return
      this.tocht = null
      this.overgang = false
      if (RUSTIG.matches) this.uiteen = 0
      this.binnen = k ? 1 : 0
      if (k) this.#hang(k)
      this.wek(400)
    }
    if (meteen && k) {
      // de pagina is herladen terwijl je hier al stond: je staat er gewoon weer
      this.bez = doelB
      this.pose = poseVan(doelB, this.#hoek())
      return klaar()
    }
    if (teVoet) {
      // te voet: door de gangen en over de trap, zoals in het echt
      const r = this.pad.route(this.bez, doelB)
      const begin = this.bez.yaw
      const b = this.bez
      let yaw = begin
      let vorig = 0
      const duur = klem(900 + r.lengte * 230, 1200, 6500)
      let klok = 0
      if (vorige && vorige !== k) this.tocht = { van: vorige, naar: k, vanB: { ...b }, vanMee: [...(vorige.mee || [0, 0, 0])], vanDeel: vorige.deel ?? 1, naarB: doelB, s: 0, lengte: r.lengte }
      await this.animeer(duur, (t) => {
        if (beurt !== this.beurt) return
        const e = t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2
        const s = e * r.lengte
        const [x, y, z] = opRoute(r, s)
        const [vx, vy, vz] = opRoute(r, s + 1.3)
        const plat = Math.hypot(vx - x, vz - z)
        if (plat > 0.15) yaw = mengHoek(yaw, Math.atan2(x - vx, z - vz), 1 - Math.exp(-(s - vorig) * 1.6))
        vorig = s
        if (this.tocht) this.tocht.s = s
        const eind = zacht(klem((t - 0.72) / 0.28, 0, 1))
        // je hoofd volgt de trap traag, even traag op elk toestel
        const kijk = klem((vy - y) * 0.35, -0.5, 0.4) * (1 - eind) + doelB.pitch * eind
        const pitch = t >= 1 ? doelB.pitch : b.pitch + (kijk - b.pitch) * (1 - Math.exp(-Math.max(0, t - klok) * duur * 0.0077))
        klok = t
        Object.assign(b, { x, y, z, yaw: mengHoek(yaw, doelB.yaw, eind), pitch })
        zweef(t, duur, LOS.teVoet, 0.9)
        this.binnen = 1
        this.pose = poseVan(b, this.#hoek())
      }, { sleutel: 'ga' })
      return klaar()
    }
    // tussen buiten en binnen: je draait op je plek en glijdt recht door de gevel
    const plek = k ? doelB : { ...this.bez }
    const vanaf = this.#hoek()
    if (k) this.bez = doelB
    await this.animeer(RUSTIG.matches ? 1 : VLUCHT, (t) => {
      if (beurt !== this.beurt) return
      const s = glij((t - (k ? 0 : 0.1)) / 0.9)
      if (k) {
        const d = glij((t - 0.5) / 0.5)
        this.pose = mengPose(van, poseVan({ ...plek, yaw: mengHoek(van.yaw, plek.yaw, d), pitch: plek.pitch * d }, this.#hoek()), s)
      } else {
        const naar = this.#buitenPose()
        const d = glij(t / 0.5)
        this.pose = mengPose(vanBinnen > 0.95 ? poseVan({ ...plek, yaw: mengHoek(plek.yaw, naar.yaw, d), pitch: plek.pitch * (1 - d) }, vanaf) : van, naar, s)
      }
      zweef(t, VLUCHT, LOS.vlucht, 0.55)
      this.binnen = vanBinnen + ((k ? 1 : 0) - vanBinnen) * s
    }, { sleutel: 'ga' })
    klaar()
  }

  /** Waar je staat en kijkt als je een ruimte binnenkomt. */
  #ingang(k, laag) {
    const [x, z] = laag?.sta || k.sta || [k.mx, k.mz]
    const b = { x, y: (laag ? laag.vloer : k.y) + OOG, z, yaw: (laag ? laag.kijk || 0 : k.kijk) * graad, pitch: (laag ? -4 : k.kantel) * graad }
    this.pad.hou(b)
    return b
  }

  /** Haalt de punten van een ruimte op, en daarna wat minder van wat ernaast ligt. */
  #haal(k) {
    k.wolk.laad(this.kwaliteit.binnen, () => this.wek())
    k.wolk.wacht.then(() => {
      if (this.actief !== k) return
      for (const b of Object.values(this.kamers)) if (b !== k && (b.verdiep === k.verdiep || this.#buiten(b, this.bez) < 2.5)) b.wolk.laad(this.kwaliteit.buur, () => this.wek())
    })
  }
  /** Afstand van een plek tot de doos van een ruimte; 0 = erin. */
  #buiten(k, b) {
    return Math.hypot(Math.max(k.x0 - b.x, 0, b.x - k.x1), Math.max(k.y - b.y, 0, b.y - k.y - k.h), Math.max(k.z0 - b.z, 0, b.z - k.z1))
  }

  #hang(k) {
    k.werk ??= hangOp(k, this)
    k.werk.toon()
  }

  /** In een ruimte is dat de ruimte zelf, in de gang het verdiep. */
  #plekVan(k, b) {
    return (k.gang && this.gangen.filter((g) => b.y >= g.vanaf).at(-1)?.id) || k.id
  }

  /** Je loopt zelf een andere ruimte binnen, of naar een ander verdiep. */
  #wissel(k, plek) {
    this.plek = plek
    if (k !== this.actief) {
      this.actief.werk?.verberg()
      this.actief = k
      this.#haal(k)
      this.#hang(k)
    }
    this.op.wissel(plek)
  }

  wijs(id) {
    if (this.wijst === id) return
    this.wijst = id
    this.op.wijs?.(id)
    this.wek(600)
  }

  // ---------- stappen ----------
  /** In welke ruimte sta je? De kleinste doos wint; wat overblijft is de gang. */
  #kamerOp(b) {
    let beste = null
    const gang = ({ niet: n }) => n && b.x > n.x[0] && b.x < n.x[1] && b.z > n.z[0] && b.z < n.z[1]
    for (const k of Object.values(this.kamers)) if (this.#buiten(k, b) === 0 && !gang(k) && (!beste || k.b * k.d < beste.b * beste.d)) beste = k
    return beste || this.actief
  }
  loop(vooruit, opzij) {
    const b = this.bez
    b.x += -Math.sin(b.yaw) * vooruit + Math.cos(b.yaw) * opzij
    b.z += -Math.cos(b.yaw) * vooruit - Math.sin(b.yaw) * opzij
    this.route = null
    this.wek()
  }

  // ---------- aanwijzen ----------
  #straal(x, y) {
    const s = (this.ray ??= new THREE.Raycaster())
    s.setFromCamera(new THREE.Vector2((x / this.W) * 2 - 1, 1 - (y / this.Hs) * 2), this.cam)
    return s
  }
  #kamerOnder(x, y) {
    const s = this.#straal(x, y).ray
    const doos = new THREE.Box3()
    const p = new THREE.Vector3()
    const { deur } = this
    if (deur && Math.cos(this.draai.yaw) > 0.2) {
      // de straatdeur gaat voor, met wat speling voor een vinger
      doos.min.set(deur.x[0] - 0.25, -0.35, -0.4)
      doos.max.set(deur.x[1] + 0.35, deur.hoog + 0.3, 0.3)
      if (s.intersectBox(doos, p)) return this.kamers[deur.ruimte] || null
    }
    let best = null
    let ver = Infinity
    for (const k of Object.values(this.kamers)) {
      doos.min.set(k.x0, k.y, k.z0)
      doos.max.set(k.x1, k.y + k.h, k.z1)
      if (!s.intersectBox(doos, p)) continue
      // de gang loopt door het hele gebouw: enkel als er geen kamer onder ligt
      const d = p.distanceTo(s.origin) + (k.gang ? 1000 : 0)
      if (d < ver) [ver, best] = [d, k]
    }
    return best
  }
  #opLogo(x, y) {
    if (!this.logo) return false
    const o = this.logo.obj.position
    return Boolean(this.#straal(x, y).ray.intersectBox(new THREE.Box3(new THREE.Vector3(-this.logo.breed / 2, o.y, o.z - 0.4), new THREE.Vector3(this.logo.breed / 2, o.y + this.logo.hoog, o.z + 0.1)), new THREE.Vector3()))
  }
  #tik(x, y) {
    if (this.overgang) return
    if (!this.actief) {
      const k = this.#kamerOnder(x, y)
      if (k) this.op.kies(k.id)
      else if (this.#opLogo(x, y)) this.op.opLogo?.()
      return
    }
    const s = this.#straal(x, y)
    const w = this.actief.werk?.raak(s)
    if (w) return this.op.werk(this.actief.id, w)
    for (const e of this.klikken) {
      if (e.ruimte !== this.actief.id) continue
      const [a, b, c, m] = e.plek
      const bol = new THREE.Sphere(new THREE.Vector3(this.actief.mx + a, this.actief.y + b, this.actief.mz + c), m)
      if (s.ray.intersectsSphere(bol)) return e.doe(this)
    }
    // stap naar de plek op het pad die het dichtst bij je tik ligt
    const { origin: o, direction: q } = s.ray
    const { d } = this.pad.afstanden(this.pad.dichtst(this.bez))
    let beste = -1
    let score = 0.42
    this.pad.p.forEach((n, i) => {
      for (const laag of [OOG - 0.1, 0.2]) {
        const w = [n[0] - o.x, n[1] - laag - o.y, n[2] - o.z]
        const t = w[0] * q.x + w[1] * q.y + w[2] * q.z
        if (t < 0.6 || t > 9) continue
        const naast = Math.hypot(w[0] - q.x * t, w[1] - q.y * t, w[2] - q.z * t) / t
        const c = naast + Math.max(0, d[i] - t) * 0.06 - Math.min(t, 3) * 0.02
        if (c < score) [score, beste] = [c, i]
      }
    })
    if (beste < 0) return
    const [px, py, pz] = this.pad.p[beste]
    this.route = this.pad.route(this.bez, { x: px, y: py, z: pz })
    this.route.s = 0
    this.route.v = 0
    this.#stil()
    this.ring.position.set(px, py - OOG + 0.03, pz)
    this.ring.visible = true
    this.op.gestapt?.()
    this.wek(400)
  }

  /** Alles wat nog beweegt, valt stil. */
  #stil() {
    Object.assign(this.vaart, { v: 0, o: 0, d: 0 })
    this.sleep.yaw = this.sleep.pitch = 0
  }

  /** Je vinger of muis veegt over het beeld: hoe sneller, hoe meer de punten wijken. */
  #veeg(e, tik = false) {
    const h = this.hand
    if (RUSTIG.matches) return
    const afstand = Math.hypot(e.clientX - h.doelX, e.clientY - h.doelY)
    h.doelX = e.clientX
    h.doelY = e.clientY
    if (tik || h.kracht < 0.02) [h.x, h.y] = [h.doelX, h.doelY]
    h.kracht = Math.min(1, h.kracht + (tik ? 0.3 : Math.min(afstand, 60) / 220))
    this.wek()
  }

  /** De punten rond je hand en je pad, het ademen, het licht en de lampen achter de ramen. */
  #leef(nu, dt) {
    const h = this.hand
    const na = (ms) => 1 - Math.exp((-dt * 1000) / ms)
    if (h.kracht > 0.004) {
      h.x += (h.doelX - h.x) * na(70)
      h.y += (h.doelY - h.y) * na(70)
      h.kracht *= Math.exp(-dt * 1.7)
      const m = this.cam.projectionMatrix.elements
      VINGER.value.set(((h.x / this.W) * 2 - 1 + m[8]) / m[0], (1 - (h.y / this.Hs) * 2 + m[9]) / m[5], LEVEN.vinger * h.kracht, 0.28 + 1.1 * (1 - this.binnen))
      this.wek()
    } else VINGER.value.z = h.kracht = 0

    const b = this.bez
    const l = (this.loopt ??= { x: b.x, y: b.y, z: b.z, kracht: 0 })
    const snel = this.actief && this.binnen > 0.95 ? Math.min(1, Math.hypot(b.x - l.x, b.y - l.y, b.z - l.z) / 0.35) : 0
    l.kracht += (snel - l.kracht) * na(snel > l.kracht ? 160 : 800)
    if (l.kracht < 0.01) l.kracht = 0
    else this.wek()
    // wat je ziet wijken volgt net achter je aan
    if (snel || l.kracht) for (const a of ['x', 'y', 'z']) l[a] += (b[a] - l[a]) * na(150)
    else Object.assign(l, { x: b.x, y: b.y, z: b.z })
    LOOP.value.set(l.x, l.y - 0.5, l.z, LEVEN.kielzog * l.kracht)

    ADEM.value = LEVEN.adem * this.binnen + LEVEN.ademBuiten * (1 - this.binnen)
    WOLKEN.value = LEVEN.wolken

    // buiten: om de zoveel seconden gaat er ergens zacht een lamp aan en weer uit
    const kamers = Object.values(this.kamers).filter((k) => !k.gang)
    const lamp = (this.lamp ??= { k: null, vanaf: nu + 4000 })
    if (this.actief || this.overgang) Object.assign(lamp, { k: null, vanaf: nu + 3000 })
    else if (nu > lamp.vanaf + 9500) Object.assign(lamp, { k: null, vanaf: nu + 1500 + Math.random() * 5000 })
    else if (!lamp.k && nu > lamp.vanaf) lamp.k = kamers[Math.floor(Math.random() * kamers.length)]
    const t = (nu - lamp.vanaf) / 1000
    const doel = lamp.k ? LEVEN.lamp * zacht(klem(t / 3, 0, 1)) * (1 - zacht(klem((t - 5.5) / 4, 0, 1))) : 0
    for (const k of kamers) {
      const u = k.wolk.u.uWarm
      u.value += ((k === lamp.k ? doel : 0) - u.value) * na(250)
      if (u.value < 0.003) u.value = 0
    }
  }

  #luister() {
    const c = this.canvas
    const vingers = new Map()
    let ver = 0
    let knijp = 0
    c.addEventListener('pointerdown', (e) => {
      try { c.setPointerCapture(e.pointerId) } catch { /* pointer is al weg */ }
      vingers.set(e.pointerId, { x: e.clientX, y: e.clientY })
      if (vingers.size === 1) ver = 0
      this.sleep.yaw = this.sleep.pitch = 0
      this.#veeg(e, true)
      knijp = 0
      this.wek()
    })
    let toen = 0
    c.addEventListener('pointermove', (e) => {
      this.#veeg(e)
      const v = vingers.get(e.pointerId)
      if (!v) {
        if (e.pointerType === 'mouse' && !this.actief && !this.overgang) {
          const k = this.#kamerOnder(e.clientX, e.clientY)
          this.wijs(k?.id || null)
          c.style.cursor = k ? 'pointer' : ''
          this.draai.doelYaw = -(e.clientX / this.W - 0.5) * 0.24
          this.draai.doelPitch = -(e.clientY / this.Hs) * 0.07
        } else if (e.pointerType === 'mouse' && this.actief && !this.overgang) c.style.cursor = this.actief.werk?.raak(this.#straal(e.clientX, e.clientY)) ? 'pointer' : 'grab'
        return
      }
      const dx = e.clientX - v.x
      const dy = e.clientY - v.y
      v.x = e.clientX
      v.y = e.clientY
      ver += Math.abs(dx) + Math.abs(dy)
      if (vingers.size === 2) {
        const [a, b] = [...vingers.values()]
        const nu = Math.hypot(a.x - b.x, a.y - b.y)
        if (knijp && this.actief) this.loop((nu - knijp) * 0.012, 0)
        knijp = nu
        return
      }
      if (ver < 7) return
      if (this.actief && !this.overgang) {
        const g = 0.0042
        const s = this.sleep
        const ms = klem(e.timeStamp - toen, 8, 80)
        toen = e.timeStamp
        if (LEVEN.uitloop && !RUSTIG.matches) {
          // onthoud hoe snel je veegt, voor als je loslaat
          s.vy = klem((s.vy || 0) * 0.5 + ((dx * g) / ms) * 500, -4, 4)
          s.vp = klem((s.vp || 0) * 0.5 + ((dy * g) / ms) * 500, -2, 2)
        }
        this.bez.yaw += dx * g
        this.bez.pitch = klem(this.bez.pitch + dy * g, -1.2, 1.2)
        this.op.gekeken?.()
      } else if (!this.actief) {
        this.draai.los = performance.now() + 2600
        this.draai.doelYaw -= dx * 0.007
        this.draai.doelPitch = klem(this.draai.doelPitch - dy * 0.003, -0.75, 0.05)
      }
      this.wek()
    })
    const los = (e) => {
      if (!vingers.delete(e.pointerId)) return
      const s = this.sleep
      if (this.actief && !this.overgang && !vingers.size && ver >= 7 && e.timeStamp - toen < 70) [s.yaw, s.pitch] = [s.vy || 0, s.vp || 0]
      s.vy = s.vp = 0
      this.wek()
      if (e.type === 'pointerup' && ver < 7 && !vingers.size) this.#tik(e.clientX, e.clientY)
    }
    c.addEventListener('pointerup', los)
    c.addEventListener('pointercancel', los)
    c.addEventListener('pointerleave', () => !this.actief && this.wijs(null))
    c.addEventListener('wheel', (e) => {
      e.preventDefault()
      if (this.actief && !this.overgang) this.loop(klem(-e.deltaY, -120, 120) * 0.004, 0)
    }, { passive: false })
    addEventListener('keydown', (e) => {
      if (e.target.closest?.('input, textarea, dialog') || e.metaKey || e.ctrlKey || e.altKey) return
      if (/^(Arrow|Key[WASDZQ]$)/.test(e.code) && this.actief) {
        this.toetsen.add(e.code)
        if (e.code.startsWith('Arrow')) e.preventDefault()
        this.op.gestapt?.()
        this.wek()
      }
    })
    addEventListener('keyup', (e) => this.toetsen.delete(e.code))
    addEventListener('blur', () => this.toetsen.clear())
    addEventListener('resize', () => this.maten())
    document.addEventListener('visibilitychange', () => this.actief?.werk?.[document.hidden ? 'verberg' : 'toon']())
  }

  // ---------- tekenen ----------
  tick(nu) {
    requestAnimationFrame(this.tick)
    const voorbij = Math.max(0, nu - (this.laatst || nu))
    const dt = Math.min(0.05, voorbij / 1000)
    this.laatst = nu
    for (const t of this.tweens) {
      // hapert het toestel, dan wacht de reis even: ze slaat nooit een stuk over
      const reis = t.sleutel === 'ga' || t.sleutel === 'los'
      t.tijd = t.tijd === null ? -t.wacht : t.tijd + (reis ? Math.min(voorbij, 50) : voorbij)
      const p = klem(t.tijd / t.ms, 0, 1)
      if (t.tijd < 0) {
        this.wek()
        continue
      }
      t.doe(p)
      this.wek()
      if (p >= 1) {
        this.tweens.delete(t)
        t.klaar()
      }
    }
    if (this.actief && !this.overgang) this.#beweeg(dt)
    else if (!this.actief) {
      const d = this.draai
      if (d.los && nu > d.los) {
        // laat los: het gebouw draait terug naar frontaal
        d.los = 0
        d.doelYaw = d.doelPitch = 0
        d.yaw = ((d.yaw + Math.PI) % 6.283185307) - Math.PI
      }
      const s = 1 - Math.exp(-dt * 5)
      const a = d.doelYaw - d.yaw
      const b = d.doelPitch - d.pitch
      if (Math.abs(a) + Math.abs(b) > 1e-4) {
        d.yaw += a * s
        d.pitch += b * s
        this.wek()
      } else if (d.los) this.wek()
      if (!this.overgang) this.pose = this.#buitenPose()
    }
    // de ruimte die je aanwijst of binnenstapt licht op
    for (const k of Object.values(this.kamers)) {
      const doel = this.wijst === k.id || k === this.actief ? 1 : 0
      const u = k.wolk.u.uKleur
      if (Math.abs(u.value - doel) > 0.002) {
        u.value += (doel - u.value) * (1 - Math.exp(-dt * (doel ? 6 : 4)))
        this.wek()
      } else u.value = doel
    }
    // wie even buiten blijft kijken, krijgt een wenk: de straatdeur licht op en ademt
    if (this.deur) {
      const aan = !this.actief && !this.overgang && nu > this.deur.na * 1000
      this.wenkSinds = aan ? this.wenkSinds || nu : 0
      const wenk = this.wenk || 0
      this.wenk = aan ? Math.max(wenk, zacht(klem((nu - this.wenkSinds) / 2600, 0, 1))) : wenk < 0.01 ? 0 : wenk * Math.exp(-dt * 7)
      if (this.wenk !== wenk) this.wek()
      this.gevel.u.uDeur.value.w = this.wenk * (RUSTIG.matches ? 0.6 : 0.58 + 0.2 * Math.sin(nu / 750))
    }
    if (!RUSTIG.matches) this.#leef(nu, dt)
    const dof = this.wijst && !this.actief ? 1 : 0
    this.dof = (this.dof || 0) + (dof - (this.dof || 0)) * (1 - Math.exp(-dt * 6))
    if (Math.abs(dof - this.dof) > 0.004) this.wek()
    // het stof zweeft altijd een beetje: in rust volstaan twintig à dertig beelden per seconde
    const rust = nu > this.wakker && !this.actief?.werk?.beweegt
    if (rust && (RUSTIG.matches || nu - (this.getekend || 0) < this.kwaliteit.rust)) return
    if (!RUSTIG.matches) TIJD.value = nu / 1000
    this.getekend = nu
    this.#teken(nu, dt)
  }

  #beweeg(dt) {
    const b = this.bez
    const t = this.toetsen
    const v = (t.has('ArrowUp') || t.has('KeyW') || t.has('KeyZ') ? 1 : 0) - (t.has('ArrowDown') || t.has('KeyS') ? 1 : 0)
    const o = (t.has('KeyD') ? 1 : 0) - (t.has('KeyA') || t.has('KeyQ') ? 1 : 0)
    const d = (t.has('ArrowLeft') ? 1 : 0) - (t.has('ArrowRight') ? 1 : 0)
    const g = this.vaart
    for (const [as, doel] of [['v', v], ['o', o], ['d', d]]) {
      g[as] = RUSTIG.matches ? doel : g[as] + (doel - g[as]) * (1 - Math.exp(-dt * (doel ? 12 : 9)))
      if (Math.abs(doel - g[as]) < 0.01) g[as] = doel
    }
    if (g.d) {
      b.yaw += g.d * dt * 1.7
      this.wek()
    }
    if (g.v || g.o) this.loop(g.v * dt * 2.3, g.o * dt * 2.3)
    // je blik glijdt nog even door nadat je loslaat
    const s = this.sleep
    if (s.yaw || s.pitch) {
      b.yaw += s.yaw * dt
      b.pitch = klem(b.pitch + s.pitch * dt, -1.2, 1.2)
      const rem = Math.exp(-dt / LEVEN.uitloop)
      s.yaw *= rem
      s.pitch *= rem
      if (Math.abs(s.yaw) + Math.abs(s.pitch) < 0.01) s.yaw = s.pitch = 0
      this.wek()
    }
    if (this.route) {
      const r = this.route
      const snel = Math.min(2.4, 0.2 + (r.lengte - r.s) * 2.4) // je komt zacht op gang en loopt zacht uit
      r.v = RUSTIG.matches ? snel : Math.min(snel, r.v + (snel - r.v) * (1 - Math.exp(-dt * 9)) + dt)
      r.s += r.v * dt
      const [x, y, z] = opRoute(r, r.s)
      Object.assign(b, { x, y, z })
      if (r.s >= r.lengte - 0.03) this.route = null
      this.wek()
    } else this.pad.hou(b)
    if (this.ring.visible) {
      this.ring.material.opacity += ((this.route ? 0.9 : 0) - this.ring.material.opacity) * (1 - Math.exp(-dt * 8))
      if (!this.route && this.ring.material.opacity < 0.03) this.ring.visible = false
      this.wek()
    }
    const k = this.#kamerOp(b)
    const plek = this.#plekVan(k, b)
    if (k !== this.actief || plek !== this.plek) this.#wissel(k, plek)
    this.pose = poseVan(b, this.#hoek())
  }

  /** Hoeveel van de vertrek- of aankomstruimte er nu rond je hangt, 0 tot 1. */
  #zwerm() {
    const { van, naar } = this.tocht
    return Math.max(van.gang ? 0 : van.deel, naar.gang ? 0 : naar.deel)
  }

  /**
   * Te voet van ruimte naar ruimte reist de ruimte waar je staat een eind met je mee terwijl
   * ze oplost, en de volgende vormt zich rond jou. Zo zie je nooit een ruimte van buitenaf in
   * het zwart hangen. Geeft terug welk deel van de punten van k je ziet.
   */
  #reis(k, deel, dt) {
    const t = this.tocht
    const mee = [0, 0, 0]
    if (t && !k.gang) {
      const bocht = Math.min(4.5, t.lengte * 0.75)
      const samen = (b, al = mee) => ['x', 'y', 'z'].forEach((a, i) => (mee[i] = al[i] + (this.bez[a] - b[a]) * 0.85))
      deel = 0
      if (k === t.van) {
        // wissel je onderweg van bestemming, dan vertrekt ze van waar ze toen hing
        deel = t.vanDeel * (1 - zacht(klem((t.s - 0.3) / bocht, 0, 1)))
        samen(t.vanB, t.vanMee)
      } else if (k === t.naar) {
        // van bij het vertrek hangt ze al ijl rond je, zodat er nooit een zwart gat valt
        deel = Math.max(0.35 * zacht(klem(t.s / 0.5, 0, 1)), zacht(klem((t.s - t.lengte + bocht + 0.3) / bocht, 0, 1)))
        samen(t.naarB)
      }
    } else if (t) deel *= 1 - 0.75 * this.#zwerm()
    k.deel ??= deel
    k.mee ??= mee
    if (k.deel < 0.02) k.mee = [...mee] // nog onzichtbaar: meteen op haar plaats
    k.deel += (deel - k.deel) * (1 - Math.exp(-dt * 9))
    if (Math.abs(deel - k.deel) < 0.004) k.deel = deel
    else this.wek()
    for (let i = 0; i < 3; i++) {
      k.mee[i] += (mee[i] - k.mee[i]) * (1 - Math.exp(-dt * 12))
      if (Math.abs(mee[i] - k.mee[i]) < 0.001) k.mee[i] = mee[i]
      else this.wek()
    }
    k.wolk.obj.position.set(k.mx + k.mee[0], k.y + k.mee[1], k.mz + k.mee[2])
    return k.deel
  }

  #teken(nu, dt) {
    zetCamera(this.cam, this.pose, this.vak, this.W, this.Hs)
    const dpr = this.r.getPixelRatio()
    const schaal = this.cam.projectionMatrix.elements[5] * this.Hs * 0.5 * dpr
    const b = this.binnen
    const plat = this.plat || 0
    const px = [Math.max(1.4, 1.02 * dpr), 2.1 * dpr]
    for (const k of Object.values(this.kamers)) {
      const { u } = k.wolk
      const hier = k === this.actief
      // binnen zie je ook wat vlakbij ligt, door de deuropeningen
      const weg = this.#buiten(k, this.bez)
      const zelfde = this.bez.y > k.y && this.bez.y < k.y + k.h // ver kijken kan enkel op hetzelfde verdiep
      const deel = this.#reis(k, hier ? 1 : Math.max(1 - b, klem(1.6 - (weg - (zelfde ? k.ver : 0)) / 1.6, 0, 1)), dt)
      u.uDeel.value = deel
      k.wolk.obj.visible = deel > 0.01
      const veel = !hier && weg > 2.5 ? this.kwaliteit.buur : this.kwaliteit.binnen
      k.wolk.teken(Math.round((this.kwaliteit.buiten + (veel - this.kwaliteit.buiten) * zacht(klem(b * 1.7 - 0.4, 0, 1))) * this.zuinig))
      const { stap, punten, maat: [B, H, D] } = k.info.scan
      const n = k.wolk.getekend
      u.uStap.value = stap ? stap * Math.sqrt(Math.max(1, punten / n)) : Math.sqrt((2 * (B * H + B * D + H * D) * 1.25) / n)
      u.uSchaal.value = schaal
      u.uMinPx.value = px[0]
      u.uMaxPx.value = px[1]
      u.uMist.value = 0.05 * b
      u.uPlat.value = plat
      u.uUiteen.value = this.uiteen || 0
      // buiten schemeren de ruimtes door de gevel, de aangewezen ruimte het sterkst
      u.uHelder.value = b ** 3 * this.felheid + (1 - b) * (0.06 + 0.26 * u.uKleur.value - 0.045 * this.dof)
      // binnen dekken meubels de muur erachter af, buiten kijk je overal doorheen
      k.wolk.dicht.visible = b > 0.6 && !(k.gang && this.tocht && this.#zwerm() > 0.15)
    }
    for (const w of [this.gevel, this.logo]) {
      if (!w) continue
      const s = w.kop.stap || 0.045
      w.u.uSchaal.value = schaal
      w.u.uStap.value = s * Math.sqrt(Math.max(1, w.kop.punten / w.getekend))
      w.u.uMinPx.value = px[0]
      w.u.uMaxPx.value = px[1]
      w.u.uPlat.value = plat
      w.u.uUiteen.value = this.uiteen || 0
      w.u.uHelder.value = w === this.gevel ? 0.2 - 0.11 * this.dof : 0.3 - 0.1 * this.dof
      w.u.uDeel.value = klem(1.15 - b * 1.6, 0, 1)
      w.obj.visible = b < 0.72
    }
    document.documentElement.style.setProperty('--binnen', klem(b * 1.6 - 0.25, 0, 1).toFixed(3))
    for (const doe of this.perBeeld) doe(nu)
    this.licht.u.uGloed.value = 0.6 + 0.3 * b
    this.licht.teken(this.scene, this.cam, nu / 1000)
    // trage toestellen tekenen wat minder punten
    this.gem = (this.gem ?? 0.016) * 0.95 + dt * 0.05
    if (this.gem > 0.045 && this.zuinig > 0.4) {
      this.zuinig *= 0.9
      this.gem = 0.03
    } else if (this.gem < 0.035 && this.zuinig < 1) this.zuinig = Math.min(1, this.zuinig * 1.004)
  }
}
