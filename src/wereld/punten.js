// Eén pointcloud: laden (in stukken), tonen en vervormen.
import * as THREE from 'three'

const KOP = 64
const vertex = /* glsl */ `
uniform vec3 uMin, uMax, uMaat;
uniform mat4 uScan;
uniform float uSnij, uGrootte, uSchaal, uMinPx, uMaxPx, uBouw, uPlat, uDeel, uLicht, uKleur, uDuo, uRand;
uniform vec4 uWervel; // plek + voortgang
attribute vec4 punt; // x, y, z en kleur (RGB565)
varying vec3 vKleur;
varying float vPx;

float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }

void main() {
  vec3 p = (uScan * vec4(mix(uMin, uMax, punt.xyz / 65535.0), 1.0)).xyz;
  float h = hash(punt.xy + 0.5);
  float weg = step(uDeel, h);
  if (uRand > 0.0) weg += step(uMaat.x * 0.5 + uRand, abs(p.x)) + step(uMaat.z * 0.5 + uRand, -p.z) + step(uSnij, p.z);

  // opbouw: van onder naar boven vallen de punten op hun plaats
  float s = clamp(uBouw * 1.7 - 0.4 * p.y / uMaat.y - 0.3 * h, 0.0, 1.0);
  s = 1.0 - pow(1.0 - s, 3.0);
  p.y += (1.0 - s) * (0.6 + 2.6 * h);

  // doorspoelen: alles draait naar één punt en komt terug
  if (uWervel.w > 0.0) {
    vec3 d = p - uWervel.xyz;
    float ver = length(d);
    float t = clamp(uWervel.w * 1.8 - ver * 0.16 - h * 0.12, 0.0, 1.0);
    t = t * t * (3.0 - 2.0 * t);
    float a = t * (5.0 + 5.0 / (0.4 + ver));
    d.xz = mat2(cos(a), -sin(a), sin(a), cos(a)) * d.xz * (1.0 - t);
    d.y = d.y * (1.0 - t) - t * t * 0.5;
    p = uWervel.xyz + d;
  }
  p.z = mix(p.z, 0.0, uPlat);

  float k = punt.w;
  vec3 kleur = vec3(floor(k / 2048.0) / 31.0, floor(mod(k, 2048.0) / 32.0) / 63.0, mod(k, 32.0) / 31.0);

  // buiten: Frontal-blauw met donkere inkt. Binnen: de echte kleuren van de scan.
  float l = pow(dot(kleur, vec3(0.299, 0.587, 0.114)) * uLicht, 0.8);
  vec3 inkt = vec3(0.012, 0.024, 0.16);
  vec3 blauw = vec3(0.149, 0.306, 1.0);
  vec3 duo = l < 0.55 ? mix(inkt, blauw, pow(l / 0.55, 1.25)) : mix(blauw, vec3(0.62, 0.71, 1.0), min(1.0, (l - 0.55) / 0.4));
  vec3 echt = 1.0 - pow(1.0 - min(kleur, 0.999), vec3(uLicht));
  vKleur = mix(kleur, mix(duo, echt, uKleur), uDuo);

  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  float ver = -mv.z;
  weg += step(ver, 0.3 + 0.9 * h * h); // vlak voor de camera lost alles op, zo stap je door muren
  vPx = clamp(uGrootte * s * uSchaal / max(ver, 0.01), uMinPx, uMaxPx);
  gl_PointSize = vPx;
  gl_Position = weg > 0.0 || s < 0.02 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * mv;
}`
const fragment = /* glsl */ `
varying vec3 vKleur;
varying float vPx;
void main() {
  if (vPx > 2.5 && length(gl_PointCoord - 0.5) > 0.5) discard;
  gl_FragColor = vec4(vKleur, 1.0);
}`

export class Wolk {
  /** kop = { punten, min, max, maat }; url mag leeg zijn als je zelf data geeft. */
  constructor(kop, { url = null, max = kop.punten, data = null, duo = 1, rand = 0 } = {}) {
    this.kop = kop
    this.url = url
    this.max = Math.min(max, kop.punten)
    this.data = data || new Uint16Array(this.max * 4)
    this.geladen = data ? this.max : 0
    this.toon = this.max
    this.attr = new THREE.BufferAttribute(this.data, 4)
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('punt', this.attr)
    geo.setDrawRange(0, this.geladen)
    this.u = {
      uMin: { value: new THREE.Vector3(...kop.min) }, uMax: { value: new THREE.Vector3(...kop.max) }, uMaat: { value: new THREE.Vector3(...kop.maat) },
      uScan: { value: new THREE.Matrix4() }, uSnij: { value: 99 }, uGrootte: { value: 0.02 }, uSchaal: { value: 1000 },
      uMinPx: { value: 1.4 }, uMaxPx: { value: 26 }, uBouw: { value: 0 }, uPlat: { value: 0 }, uDeel: { value: 1 }, uLicht: { value: 1 },
      uKleur: { value: 0 }, uDuo: { value: duo }, uRand: { value: rand }, uWervel: { value: new THREE.Vector4(0, 0, 0, 0) },
    }
    this.obj = new THREE.Points(geo, new THREE.ShaderMaterial({ uniforms: this.u, vertexShader: vertex, fragmentShader: fragment }))
    this.obj.frustumCulled = false
  }

  /** Haalt punten op tot er `doel` zijn. Roept `verder` op terwijl ze binnenkomen. */
  laad(doel, verder = () => {}) {
    doel = Math.min(doel, this.max)
    this.wacht = (this.wacht || Promise.resolve()).then(() => this.#haal(doel, verder)).catch((e) => console.warn(this.url, e))
    return this.wacht
  }

  async #haal(doel, verder) {
    if (this.geladen >= doel) return
    const start = KOP + this.geladen * 8
    const stop = KOP + doel * 8
    const af = new AbortController()
    const res = await fetch(this.url, { headers: { Range: `bytes=${start}-${stop - 1}` }, signal: af.signal })
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    const bytes = new Uint8Array(this.data.buffer)
    let plek = res.status === 206 ? start : 0 // server zonder Range: van voor af aan lezen en overslaan
    const lezer = res.body.getReader()
    let laatst = 0
    for (;;) {
      const { done, value } = await lezer.read()
      if (done) break
      const a = Math.max(0, start - plek)
      const b = Math.min(value.length, stop - plek)
      if (b > a) bytes.set(value.subarray(a, b), plek + a - KOP)
      plek += value.length
      if (performance.now() - laatst > 90 || plek >= stop) {
        laatst = performance.now()
        this.#zet(Math.max(this.geladen, Math.floor((Math.min(plek, stop) - KOP) / 8)))
        verder()
      }
      if (plek >= stop) {
        af.abort()
        break
      }
    }
    this.#zet(Math.max(this.geladen, Math.floor((Math.min(plek, stop) - KOP) / 8)))
    verder()
  }

  #zet(n) {
    if (n <= this.geladen) return
    this.attr.addUpdateRange(this.geladen * 4, (n - this.geladen) * 4)
    this.attr.needsUpdate = true
    this.geladen = n
    this.teken()
  }

  /** Een greep uit de punten in meter, binnen de ruimte (na het afstellen). */
  losse(n) {
    n = Math.min(n, this.geladen)
    const uit = new Float32Array(n * 3)
    const v = new THREE.Vector3()
    const { min, max } = this.kop
    for (let i = 0; i < n; i++) {
      v.set(...[0, 1, 2].map((k) => min[k] + (this.data[i * 4 + k] / 65535) * (max[k] - min[k]))).applyMatrix4(this.u.uScan.value).toArray(uit, i * 3)
    }
    return uit
  }

  teken(n = this.toon) {
    this.toon = n
    this.obj.geometry.setDrawRange(0, Math.min(n, this.geladen))
  }

  get getekend() {
    return Math.max(1, Math.min(this.toon, this.geladen))
  }
}

/** Maakt een wolk van losse punten [x,y,z,r,g,b] (kleur 0..1). */
export function wolkVan(punten, opties = {}) {
  const n = punten.length / 6
  const min = [Infinity, Infinity, Infinity]
  const max = [-Infinity, -Infinity, -Infinity]
  for (let i = 0; i < n; i++)
    for (let k = 0; k < 3; k++) {
      min[k] = Math.min(min[k], punten[i * 6 + k])
      max[k] = Math.max(max[k], punten[i * 6 + k])
    }
  const data = new Uint16Array(n * 4)
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < 3; k++) data[i * 4 + k] = Math.round(((punten[i * 6 + k] - min[k]) / (max[k] - min[k] || 1)) * 65535)
    const [r, g, b] = [3, 4, 5].map((k) => Math.max(0, Math.min(1, punten[i * 6 + k])))
    data[i * 4 + 3] = (Math.round(r * 31) << 11) | (Math.round(g * 63) << 5) | Math.round(b * 31)
  }
  const maat = [max[0] - min[0], Math.max(0.1, max[1]), max[2] - min[2]]
  return new Wolk({ punten: n, min, max, maat }, { data, duo: 0, ...opties })
}
