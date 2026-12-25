// Hangt foto's en video's op in een ruimte. Zonder `plek` zoekt elk werk zelf een
// stuk muur; met `plek: [x, hoogte, z, draai]` in het .md-bestand hang je het exact.
import * as THREE from 'three'

// Beeld dat na de belichting in licht.js weer zijn eigen kleuren heeft.
const doekStof = () =>
  new THREE.ShaderMaterial({
    uniforms: { map: { value: null }, uKleur: { value: new THREE.Vector3(0.03, 0.05, 0.12) }, uAan: { value: 0 } },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform sampler2D map; uniform vec3 uKleur; uniform float uAan; varying vec2 vUv;
      void main() {
        vec3 k = mix(uKleur, texture2D(map, vUv).rgb, uAan);
        gl_FragColor = vec4(-log(1.0 - pow(k * 0.94, vec3(1.3))) / 1.6, 1.0);
      }`,
    side: THREE.DoubleSide,
  })
const toonOp = (doek, t) => {
  doek.material.uniforms.map.value = t
  doek.material.uniforms.uAan.value = 1
}

export function hangOp(k, wereld) {
  const groep = new THREE.Group()
  groep.position.set(k.mx, k.y, k.mz)
  wereld.scene.add(groep)
  const klein = k.b < 2.4
  const maxB = klein ? 0.52 : 1.0
  const maxH = klein ? 0.6 : 0.85
  const oog = klein ? 1.35 : 1.6
  // vrije plekken: achterwand, dan links en rechts, van achter naar voor
  const plekken = []
  const stap = maxB + (klein ? 0.08 : 0.25)
  const n = Math.max(1, Math.floor((k.b - 0.4) / stap))
  for (let i = 0; i < n; i++) plekken.push([(i - (n - 1) / 2) * stap, oog, -k.d / 2 + 0.14, 0])
  for (let z = -k.d / 2 + 0.75; z < k.d / 2 - 0.7; z += stap) {
    plekken.push([-k.b / 2 + 0.14, oog, z, 90])
    plekken.push([k.b / 2 - 0.14, oog, z, -90])
  }
  // schuif elk werk naar voor tot het niet meer achter een schouw, kast of paneel zit
  const pt = k.wolk.losse(40000)
  const voorruimte = ([x, y, z, g]) => {
    const uit = []
    for (let i = 0; i < pt.length; i += 3) {
      if (Math.abs(pt[i + 1] - y) > maxH * 0.45) continue
      const langs = g ? pt[i + 2] - z : pt[i] - x
      const af = g ? (g > 0 ? pt[i] - x : x - pt[i]) : pt[i + 2] - z
      if (Math.abs(langs) < maxB * 0.48 && af > -0.1 && af < 0.6) uit.push(af)
    }
    uit.sort((a, b) => a - b)
    return uit.length > 30 ? Math.max(0, uit[Math.floor(uit.length * 0.96)] + 0.05) : 0
  }
  const stukken = []
  const items = k.info.werk.filter((w) => w.soort === 'beeld' || w.soort === 'video')
  items.forEach((w, i) => {
    let p = w.plek
    if (!p) {
      if (!plekken[i]) return
      const [x, y, z, g] = plekken[i]
      const v = voorruimte(plekken[i])
      p = [x + (g > 0 ? v : g < 0 ? -v : 0), y, g ? z : z + v, g]
    }
    const doek = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), doekStof())
    doek.position.set(p[0], p[1], p[2])
    doek.rotation.y = ((p[3] || 0) * Math.PI) / 180
    doek.scale.set(maxB * 0.8, maxH * 0.6, 1)
    doek.visible = false
    doek.userData.werk = w
    groep.add(doek)
    stukken.push({ w, doek })
  })
  const maat = (doek, b, h) => {
    const s = Math.min(maxB / b, maxH / h)
    doek.scale.set(b * s, h * s, 1)
  }
  let geladen = false
  const laad = () => {
    geladen = true
    let video = 0
    for (const s of stukken) {
      const url = wereld.urls[s.w.pad]
      if (s.w.soort === 'beeld') {
        new THREE.TextureLoader().load(url, (t) => {
          toonOp(s.doek, t)
          maat(s.doek, t.image.width, t.image.height)
          wereld.wek()
        })
      } else if (video++ < 4) {
        const v = document.createElement('video')
        Object.assign(v, { src: url, muted: true, loop: true, playsInline: true, preload: 'metadata' })
        v.addEventListener('loadeddata', () => {
          const t = new THREE.VideoTexture(v)
          toonOp(s.doek, t)
          maat(s.doek, v.videoWidth, v.videoHeight)
          wereld.wek()
        })
        s.video = v
      }
    }
  }
  return {
    beweegt: false,
    toon() {
      if (!stukken.length) return
      if (!geladen) laad()
      for (const s of stukken) {
        s.doek.visible = true
        s.video?.play().then(() => (this.beweegt = true)).catch(() => {})
      }
      wereld.wek()
    },
    verberg() {
      this.beweegt = false
      for (const s of stukken) {
        s.doek.visible = false
        s.video?.pause()
      }
    },
    raak(ray) {
      const r = ray.intersectObjects(stukken.filter((s) => s.doek.visible).map((s) => s.doek), false)[0]
      return r?.object.userData.werk || null
    },
  }
}
