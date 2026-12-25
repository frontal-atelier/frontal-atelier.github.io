// De 3D-wereld: tekenen, kijken, stappen, tikken. Weet niets van de pagina errond;
// die luistert via `op.kies`, `op.wissel`, `op.werk` en `op.wijs`.
import * as THREE from 'three'
import { bouw, maakSchil, maakLogo } from './gebouw.js'
import { mengPose, poseVan, zetCamera, zacht } from './camera.js'
import { hangOp } from './werken.js'

const OOG = 1.58
const klem = (v, a, b) => Math.max(a, Math.min(b, v))
const RUSTIG = matchMedia('(prefers-reduced-motion: reduce)')

export class Wereld {
  constructor(canvas, inhoud, urls, op) {
    this.canvas = canvas
    this.op = op
    this.urls = urls
    const telefoon = matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 820
    this.kwaliteit = telefoon ? { buiten: 42000, binnen: 230000, dpr: 2 } : { buiten: 80000, binnen: 600000, dpr: 2 }
    this.r = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: false, powerPreference: 'high-performance' })
    this.r.setClearColor(0, 0)
    this.scene = new THREE.Scene()
    this.cam = new THREE.PerspectiveCamera()
    Object.assign(this, bouw(inhoud, urls, this.kwaliteit)) // groep, kamers, lagen, B, H, dak
    this.scene.add(this.groep)
    this.schil = maakSchil(this)
    this.groep.add(this.schil.obj)
    this.binnen = 0 // 0 = buiten, 1 = binnen
    this.actief = null
    this.wijst = null
    this.bez = { x: 0, y: OOG, z: 0, yaw: 0, pitch: 0 }
    this.draai = { yaw: 0, pitch: 0, doelYaw: 0, doelPitch: 0, los: 0 }
    this.vak = { x: 0, y: 0, b: 1, h: 1 }
    this.doelVak = null
    this.tweens = new Set()
    this.toetsen = new Set()
    this.klikken = [] // easter eggs: { ruimte, plek, doe }
    this.perBeeld = [] // easter eggs die elk beeld iets doen
    this.wakker = 0
    this.zuinig = 1
    this.ring = new THREE.Mesh(new THREE.RingGeometry(0.11, 0.15, 40), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthTest: false }))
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
    maakLogo(this, this.kwaliteit.buiten > 50000 ? 1 : 0.6).then((l) => {
      this.logo = l
      this.groep.add(l.obj)
      this.maten()
      this.#opbouw(l, 500)
      this.op.logo?.()
    })
    this.#opbouw(this.schil, 0)
    let i = 0
    // van onder naar boven, de ruimte waar je naartoe wil eerst
    const rij = [...this.lagen].reverse().flatMap((v) => v.kamers)
    await Promise.all(
      rij.map((k) => {
        const wacht = i++ * 90
        k.wolk.laad(this.kwaliteit.buiten, () => {
          if (!k.op) {
            k.op = true
            this.#opbouw(k.wolk, wacht)
          }
          this.wek()
        })
        return k.wolk.wacht
      })
    )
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
    return new Promise((klaar) => this.tweens.add({ start: performance.now() + wacht, ms: Math.max(1, ms), doe, klaar, sleutel }))
  }

  // ---------- beeldvlak ----------
  maten() {
    const W = (this.W = innerWidth)
    const H = (this.Hs = innerHeight)
    const dpr = Math.min(devicePixelRatio || 1, this.kwaliteit.dpr)
    this.r.setPixelRatio(dpr)
    this.r.setSize(W, H, false)
    const v = this.op.vak(this.actief ? 'binnen' : 'buiten')
    this.doelVak = v
    if (this.vak.b <= 1) this.vak = { ...v }
    else {
      const van = { ...this.vak }
      this.animeer(RUSTIG.matches ? 1 : 420, (t) => {
        const e = 1 - (1 - t) ** 3
        for (const k of ['x', 'y', 'b', 'h']) this.vak[k] = van[k] + (this.doelVak[k] - van[k]) * e
      }, { sleutel: 'vak' })
    }
    this.wek(500)
  }

  #buitenPose() {
    const v = this.actief || this.overgang ? this.op.vak('buiten') : this.vak
    const top = this.logo ? this.logo.hoog + 0.12 : this.B * 0.27
    const hoog = this.dak + top
    const h = Math.max((hoog / 2) * 1.05, (((this.B / 2 + 0.3) * 1.04) / v.b) * v.h)
    return { f: [0, hoog / 2 - 0.05, -2], h, t: Math.tan((6 * Math.PI) / 180), yaw: this.draai.yaw, pitch: this.draai.pitch }
  }
  #hoek() {
    // smal scherm: hogere openingshoek, zodat je genoeg van de ruimte ziet
    const a = this.vak.b / this.vak.h
    return Math.tan((klem(46 - a * 14, 27, 41) * Math.PI) / 180)
  }

  // ---------- binnen en buiten ----------
  async ga(id) {
    const k = id ? this.kamers[id] : null
    if (k === this.actief && !this.overgang) return
    const beurt = (this.beurt = (this.beurt || 0) + 1)
    const vorige = this.actief
    const van = (this.pose ??= this.#buitenPose())
    this.stap = null
    this.ring.visible = false
    this.actief = k
    this.overgang = true
    this.wijs(null)
    if (k) {
      k.wolk.laad(this.kwaliteit.binnen, () => this.wek())
      this.bez = { x: k.mx, y: k.y + OOG, z: this.#voorste(k) - (k.info.schets ? 0 : 0.9), yaw: 0, pitch: k.d < 3.5 ? -0.2 : this.op.vak('binnen').b < 600 ? -0.13 : -0.06 }
    }
    this.maten()
    if (vorige && vorige !== k) vorige.werk?.verberg()
    const snel = RUSTIG.matches
    const vanBinnen = this.binnen
    // van kamer naar kamer: even achteruit tot je het gebouw weer ziet
    const via = k && vorige && vanBinnen > 0.5 ? this.#buitenPose() : null
    if (via) via.h *= 0.62
    await this.animeer(snel ? 1 : via ? 2600 : 1900, (t) => {
      if (beurt !== this.beurt) return
      const doel = k ? poseVan(this.bez, this.#hoek(), k.d - 0.8) : this.#buitenPose()
      if (via) {
        this.pose = t < 0.5 ? mengPose(van, via, zacht(t * 2)) : mengPose(via, doel, zacht(t * 2 - 1))
        this.binnen = t < 0.5 ? 1 - zacht(t * 2) * 0.8 : 0.2 + zacht(t * 2 - 1) * 0.8
        this.toonKamer = t < 0.5 ? vorige : k
      } else {
        this.pose = mengPose(van, doel, zacht(t))
        this.binnen = vanBinnen + ((k ? 1 : 0) - vanBinnen) * zacht(t)
        this.toonKamer = k || vorige
      }
    }, { sleutel: 'ga' })
    if (beurt !== this.beurt) return
    this.overgang = false
    this.toonKamer = k
    this.binnen = k ? 1 : 0
    if (k) this.#hang(k)
    this.wek(400)
  }

  #hang(k) {
    k.werk ??= hangOp(k, this)
    k.werk.toon()
  }

  /** Stap te voet over naar een andere kamer op hetzelfde verdiep. */
  #wissel(k) {
    const vorige = this.actief
    vorige.werk?.verberg()
    this.actief = this.toonKamer = k
    k.wolk.laad(this.kwaliteit.binnen, () => this.wek())
    this.#hang(k)
    this.op.wissel(k.id)
  }

  wijs(id) {
    if (this.wijst === id) return
    this.wijst = id
    this.op.wijs?.(id)
    this.wek(600)
  }

  // ---------- stappen ----------
  #kamerOp(x) {
    const rij = this.actief.verdiep.kamers
    let beste = rij[0]
    for (const k of rij) if (Math.abs(x - klem(x, k.x0, k.x1)) < Math.abs(x - klem(x, beste.x0, beste.x1))) beste = k
    return beste
  }
  #houBinnen(b) {
    const rij = this.actief.verdiep.kamers
    b.x = klem(b.x, rij[0].x0 + 0.4, rij.at(-1).x1 - 0.4)
    const k = this.#kamerOp(b.x)
    b.z = klem(b.z, k.voor - k.d + 0.5, this.#voorste(k))
    b.y = k.y + OOG
    return k
  }
  /** Hoe ver je naar voor mag staan. In een kleine kamer of op een smal scherm sta je op het balkon. */
  #voorste(k) {
    if (k.d < 3.5) return k.voor + 1.15
    const v = this.op.vak('binnen')
    return k.voor + (v.b / v.h < 0.9 ? 0.4 : -0.45)
  }
  loop(vooruit, opzij) {
    const b = this.bez
    b.x += -Math.sin(b.yaw) * vooruit + Math.cos(b.yaw) * opzij
    b.z += -Math.cos(b.yaw) * vooruit - Math.sin(b.yaw) * opzij
    this.stap = null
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
    let best = null
    let ver = Infinity
    for (const k of Object.values(this.kamers)) {
      doos.min.set(k.x0, k.y, -k.d)
      doos.max.set(k.x1, k.y + k.h, 0)
      if (s.intersectBox(doos, p) && p.distanceTo(s.origin) < ver) {
        ver = p.distanceTo(s.origin)
        best = k
      }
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
    // stap naar het punt op de vloer of tegen de muur waar je tikt
    const k = this.actief
    const rij = k.verdiep.kamers
    const d = new THREE.Box3(new THREE.Vector3(rij[0].x0, k.y, -k.d), new THREE.Vector3(rij.at(-1).x1, k.y + k.h, 1.2))
    const { origin: o, direction: q } = s.ray
    let t = Infinity
    for (const as of ['x', 'y', 'z']) if (Math.abs(q[as]) > 1e-5) t = Math.min(t, ((q[as] > 0 ? d.max[as] : d.min[as]) - o[as]) / q[as])
    const vloer = q.y < 0 && Math.abs(o.y + q.y * t - k.y) < 0.01
    const plat = Math.hypot(q.x, q.z) || 1
    const af = Math.max(0, t * plat - (vloer ? 0 : 0.9))
    const doel = { x: o.x + (q.x / plat) * af, z: o.z + (q.z / plat) * af }
    this.#houBinnen(doel)
    this.stap = doel
    this.ring.position.set(doel.x, k.y + 0.02, doel.z)
    this.ring.visible = true
    this.op.gestapt?.()
    this.wek(400)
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
      knijp = 0
      this.wek()
    })
    c.addEventListener('pointermove', (e) => {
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
    const dt = Math.min(0.05, (nu - (this.laatst || nu)) / 1000)
    this.laatst = nu
    for (const t of this.tweens) {
      const p = klem((nu - t.start) / t.ms, 0, 1)
      if (nu < t.start) {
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
    // kleuren gaan aan in de ruimte die je aanwijst of binnenstapt
    for (const k of Object.values(this.kamers)) {
      const doel = this.wijst === k.id || k === this.toonKamer ? 1 : 0
      const u = k.wolk.u.uKleur
      if (Math.abs(u.value - doel) > 0.002) {
        u.value += (doel - u.value) * (1 - Math.exp(-dt * (doel ? 6 : 4)))
        this.wek()
      } else u.value = doel
    }
    if (nu > this.wakker && !this.actief?.werk?.beweegt) return
    this.#teken(nu, dt)
  }

  #beweeg(dt) {
    const b = this.bez
    const t = this.toetsen
    const v = (t.has('ArrowUp') || t.has('KeyW') || t.has('KeyZ') ? 1 : 0) - (t.has('ArrowDown') || t.has('KeyS') ? 1 : 0)
    const o = (t.has('KeyD') ? 1 : 0) - (t.has('KeyA') || t.has('KeyQ') ? 1 : 0)
    const d = (t.has('ArrowLeft') ? 1 : 0) - (t.has('ArrowRight') ? 1 : 0)
    if (d) {
      b.yaw += d * dt * 1.7
      this.wek()
    }
    if (v || o) this.loop(v * dt * 2.3, o * dt * 2.3)
    if (this.stap) {
      const dx = this.stap.x - b.x
      const dz = this.stap.z - b.z
      const ver = Math.hypot(dx, dz)
      if (ver < 0.04) this.stap = null
      else {
        const s = Math.min(ver, Math.min(2.6, 0.5 + ver * 2.4) * dt) / ver
        b.x += dx * s
        b.z += dz * s
      }
      this.wek()
    }
    if (this.ring.visible) {
      this.ring.material.opacity += ((this.stap ? 0.9 : 0) - this.ring.material.opacity) * (1 - Math.exp(-dt * 8))
      if (!this.stap && this.ring.material.opacity < 0.03) this.ring.visible = false
      this.wek()
    }
    const k = this.#houBinnen(b)
    if (k !== this.actief) this.#wissel(k)
    this.pose = poseVan(b, this.#hoek(), k.d - 0.8)
  }

  #teken(nu, dt) {
    zetCamera(this.cam, this.pose, this.vak, this.W, this.Hs)
    const dpr = this.r.getPixelRatio()
    const schaal = this.cam.projectionMatrix.elements[5] * this.Hs * 0.5 * dpr
    const b = this.binnen
    const plat = this.plat || 0
    for (const k of Object.values(this.kamers)) {
      const { u } = k.wolk
      const hier = k === this.toonKamer
      // de buurkamer schemert door de muur als je er dichtbij komt
      let deel = hier ? 1 : 1 - b
      if (!hier && this.actief && !this.overgang && k.verdiep === this.actief.verdiep) deel = klem(1.5 - Math.max(k.x0 - this.bez.x, this.bez.x - k.x1), 0, 1)
      u.uDeel.value = deel
      k.wolk.obj.visible = deel > 0.01
      k.wolk.teken(Math.round((hier || deel < 1 || b > 0.5 ? this.kwaliteit.binnen : this.kwaliteit.buiten) * this.zuinig))
      const [B, H, D] = k.info.scan.maat
      const n = k.wolk.getekend
      const buiten = Math.sqrt((B * H * 1.5) / Math.min(n, this.kwaliteit.buiten))
      const binnen = Math.sqrt((2 * (B * H + B * D + H * D) * 1.25) / n) * (k.info.schets ? 1.05 : 1.0)
      const m = hier ? b : 0
      u.uGrootte.value = buiten + (binnen - buiten) * m
      u.uSchaal.value = schaal
      u.uMinPx.value = 1.25 * dpr
      u.uMaxPx.value = 20 * dpr
      // de straatgevel verschijnt pas als je er voorbij bent
      const open = hier && b > 0.9 && this.bez.z < k.voor - 0.3 ? 1 : 0
      k.open = (k.open || 0) + (open - (k.open || 0)) * (1 - Math.exp(-dt * 5))
      if (Math.abs(open - k.open) > 0.01) this.wek()
      u.uSnij.value = k.snij + k.open * (k.d / 2 - k.snij + 0.4)
      u.uPlat.value = plat
    }
    for (const w of [this.schil, this.logo]) {
      if (!w) continue
      w.u.uSchaal.value = schaal
      w.u.uGrootte.value = w === this.logo ? 0.055 : 0.035
      w.u.uMinPx.value = 1.3 * dpr
      w.u.uPlat.value = plat
      w.u.uDeel.value = klem(1 - b * 2.2, 0, 1)
      w.obj.visible = b < 0.45
    }
    document.documentElement.style.setProperty('--binnen', klem(b * 1.6 - 0.25, 0, 1).toFixed(3))
    for (const doe of this.perBeeld) doe(nu)
    this.r.render(this.scene, this.cam)
    // trage toestellen tekenen wat minder punten
    this.gem = (this.gem ?? 0.016) * 0.95 + dt * 0.05
    if (this.gem > 0.045 && this.zuinig > 0.4) {
      this.zuinig *= 0.9
      this.gem = 0.03
    } else if (this.gem < 0.035 && this.zuinig < 1) this.zuinig = Math.min(1, this.zuinig * 1.004)
  }
}
