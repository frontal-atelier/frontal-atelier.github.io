// Eén pointcloud: laden (in stukken), tonen en vervormen.
import * as THREE from 'three'

const KOP = 64
/** Eén klok voor al het zwevende stof. */
export const TIJD = { value: 0 }
// wat jij doet, gedeeld door alle wolken: je vinger (richting x en y, kracht, straal in meter),
// waar je loopt (plek + kracht), hoe diep het gebouw ademt (meter) en hoe sterk het licht wisselt
export const VINGER = { value: new THREE.Vector4(0, 0, 0, 0.3) }
export const LOOP = { value: new THREE.Vector4(0, 0, 0, 0) }
export const ADEM = { value: 0 }
export const WOLKEN = { value: 0 }

// Twee keer dezelfde punten: eerst onzichtbaar en dik, zodat meubels de muur erachter
// afdekken (DICHT), dan als fijne lichtpuntjes die bij elkaar optellen.
const vertex = /* glsl */ `
uniform vec3 uMin, uMax, uMaat, uGlans;
uniform mat4 uScan;
uniform float uStap, uGrof, uSchaal, uMinPx, uMaxPx, uBouw, uPlat, uDeel, uLicht, uKleur, uDuo, uHelder, uTijd, uStof, uMist, uVlak, uKant, uUiteen, uAdem, uWolken, uWarm;
uniform vec4 uVinger, uLoop;
uniform vec2 uRitme; // tempo en fase: elke ruimte ademt op haar eigen maat
uniform vec4 uWervel; // plek + voortgang
uniform vec4 uDeur; // van x, tot x, hoogte, hoe fel
attribute vec4 punt; // x, y, z en kleur (RGB565)
varying vec3 vKleur;
varying float vPx;

float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }

void main() {
  vec3 p = (uScan * vec4(mix(uMin, uMax, punt.xyz / 65535.0), 1.0)).xyz;
  float h = hash(punt.xy + 0.5);
  float h2 = hash(punt.zx + 3.7);
  float weg = step(uDeel, h);

  // stof: een paar punten zijn losgekomen en zweven
  float los = step(h2, uStof);
  if (los > 0.5) {
    float a = h * 6.2831853;
    float b = hash(punt.yz + 9.1);
    float ver = 0.03 + 0.55 * b * b * b;
    p += vec3(cos(a), 0.7 * sin(a * 3.0), sin(a)) * ver;
    p += 0.05 * vec3(sin(uTijd * 0.31 + a * 5.0), sin(uTijd * 0.23 + a * 9.0), cos(uTijd * 0.27 + a * 7.0));
  }

  // onderweg laten de punten elkaar even los: de meeste een beetje, enkele ver
  float uit = 0.0;
  float waaier = 0.0;
  if (uUiteen > 0.0) {
    float a = hash(punt.yx + 5.3) * 6.2831853;
    waaier = hash(punt.xz + 2.9);
    float b = waaier;
    uit = smoothstep(0.0, 1.0, clamp(uUiteen * 1.35 - 0.35 * h, 0.0, 1.0));
    a += 1.6 * uit + 0.35 * sin(uTijd * 0.9 + h * 6.2831853); // ze komen met een bochtje terug
    vec3 kant3 = vec3(cos(a), 1.5 * h2 - 0.6, sin(a));
    p += uit * (0.05 + 0.10 * b + 0.65 * b * b * b * b * b) * kant3;
  }

  // ademen: een trage golf van enkele millimeters, waarin buren samen bewegen
  if (uAdem > 0.0) {
    float golf = sin(dot(p, vec3(1.3, 0.9, 1.1)) + uTijd * uRitme.x + uRitme.y) + 0.6 * sin(dot(p, vec3(-0.8, 1.7, 0.6)) - uTijd * uRitme.x * 0.63 + uRitme.y * 2.0);
    p += uAdem * golf * vec3(sin(p.z * 0.7 + uRitme.y), 0.5, cos(p.x * 0.7));
  }

  // kielzog: wat vlak langs je pad ligt, wijkt even en valt achter je terug
  if (uLoop.w > 0.0) {
    vec3 q = (modelMatrix * vec4(p, 1.0)).xyz - uLoop.xyz;
    q.y *= 0.4;
    p += normalize(q + 0.001) * exp(-dot(q, q) / 0.8) * uLoop.w * (0.03 + 0.2 * h2 * h2);
  }

  // opbouw: de punten waaien van onder naar boven op hun plaats
  float s = clamp(uBouw * 1.7 - 0.4 * p.y / uMaat.y - 0.3 * h, 0.0, 1.0);
  s = 1.0 - pow(1.0 - s, 3.0);
  p += (1.0 - s) * vec3(1.6 * (h2 - 0.5), 0.3 + 1.4 * h, 1.4 * (fract(h * 7.0) - 0.3));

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
  p.z = mix(p.z, uVlak, uPlat);

  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  // je vinger of muis duwt de punten opzij, op elke diepte even breed
  float duw = 0.0;
  if (uVinger.z > 0.0) {
    vec3 straal = normalize(vec3(uVinger.xy, -1.0));
    vec3 q = mv.xyz - straal * dot(mv.xyz, straal);
    float af = length(q);
    duw = exp(-af * af / (uVinger.w * uVinger.w)) * uVinger.z;
    mv.xyz += q / max(af, 0.02) * duw * uVinger.w * (0.04 + 0.9 * h2 * h2);
  }
  float ver = max(-mv.z, 0.01);
  weg += step(ver, 0.25 + 0.5 * h * h); // vlak voor de camera lost alles op
  float cel = uStap * uSchaal / ver; // afstand tussen twee punten, in pixels
  // hoe schuin je op het vlak kijkt: 1 = er recht op, 0 = er langs
  float kant = uKant * mod(punt.w, 4.0);
  vec3 as = vec3(step(abs(kant - 1.0), 0.1), step(abs(kant - 2.0), 0.1), step(abs(kant - 3.0), 0.1));
  float recht = kant > 0.5 ? abs(dot(normalize((modelViewMatrix * uScan * vec4(as, 0.0)).xyz), normalize(mv.xyz))) : 0.6;

#ifdef DICHT
  // punten die ver wegwaaien of vlak voor je neus hangen dekken onderweg niets af,
  // anders drijven er zwarte blokjes door het beeld
  float dik = uGrof * uSchaal / ver * 1.25;
  gl_PointSize = clamp(dik, 1.0, 160.0) * (1.0 - 0.3 * uit);
  weg += step(0.12, duw) + step(0.3, uit * waaier) + step((7.0 + 9.0 * h2) * pow(50.0, 1.0 - smoothstep(0.0, 0.3, uUiteen)), dik);
  // enkel de diepte schuift op, niet de plek op het scherm; langs een muur wat meer
  float speling = 0.012 + 0.006 * ver + 0.7 * uGrof * (0.7 + sqrt(1.0 - recht * recht) / max(recht, 0.05)) + 0.4 * uUiteen;
  weg += los + step(s, 0.98);
  gl_Position = projectionMatrix * mv;
  vec4 achter = projectionMatrix * vec4(mv.xy, mv.z - speling, 1.0);
  gl_Position.z = achter.z / achter.w * gl_Position.w;
  if (weg > 0.0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
#else
  float k = punt.w;
  vec3 kleur = vec3(floor(k / 2048.0) / 31.0, floor(mod(k, 2048.0) / 32.0) / 63.0, uKant > 0.5 ? floor(mod(k, 32.0) / 4.0) / 7.0 : mod(k, 32.0) / 31.0);
  float l = min(1.0, dot(kleur, vec3(0.299, 0.587, 0.114)) * uLicht);

  // koel licht, met hier en daar een zweem paars en zeegroen
  float zweem = sin(p.x * 0.9 + p.y * 1.3) * sin(p.z * 0.8 - p.y * 0.5 + 1.0);
  vec3 koud = mix(vec3(0.20, 0.32, 0.72), vec3(0.62, 0.80, 1.0), smoothstep(0.02, 0.75, l));
  koud *= mix(vec3(1.0), zweem > 0.0 ? vec3(0.80, 1.06, 1.0) : vec3(1.14, 0.92, 1.05), abs(zweem) * 0.7);
  vec3 echt = kleur * uLicht * vec3(0.86, 0.95, 1.12);
  vec3 c = mix(koud * (0.085 + 1.05 * pow(l, 0.85)), echt, uKleur * 0.3) * uGlans;
  c = mix(kleur, c, uDuo);

  vPx = clamp(cel * 0.62, uMinPx, uMaxPx);
  float kracht = min(1.0, cel * cel / (vPx * vPx) * 0.46 * pow(max(recht, 0.06), 0.5)); // randen iets feller
  kracht *= exp(-ver * uMist) * uHelder * smoothstep(0.0, 0.5, s) * (1.0 + los * 0.8) * (1.0 - 0.35 * uUiteen);
  if (uWolken > 0.0) {
    // het licht wisselt traag, alsof er buiten wolken voorbijgaan
    vec3 q = (modelMatrix * vec4(p, 1.0)).xyz;
    kracht *= 1.0 + uWolken * sin(q.x * 0.35 + q.z * 0.22 + uTijd * 0.21) * sin(q.y * 0.3 - uTijd * 0.13 + 1.3);
  }
  vKleur = c * kracht;
  // buiten gaat er af en toe achter een raam een warmer licht aan
  if (uWarm > 0.0) vKleur = mix(vKleur, vec3(1.0, 0.6, 0.26) * dot(vKleur, vec3(0.8)), uWarm);
  if (uDeur.w > 0.0) {
    // de straatdeur gloeit, met een plasje licht op de stoep
    float naast = max(max(uDeur.x - p.x, p.x - uDeur.y), p.y - uDeur.z);
    float deur = smoothstep(0.09, 0.03, naast) * step(-0.5, p.z) * step(p.z, 0.12);
    vec2 plas = vec2(p.x - 0.5 * (uDeur.x + uDeur.y), p.z * 0.75) / (uDeur.y - uDeur.x);
    float stoep = step(p.y, 0.05) * step(0.05, p.z) * exp(-1.6 * dot(plas, plas));
    float geel = uDeur.w * max(deur, 0.8 * stoep);
    vKleur = mix(vKleur, vec3(1.0, 0.82, 0.05) * (dot(vKleur, vec3(0.4)) + 0.10 * kracht) * 2.6, geel);
  }
  gl_PointSize = vPx;
  gl_Position = weg > 0.0 || s < 0.02 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * mv;
#endif
}`
const fragment = /* glsl */ `
varying vec3 vKleur;
varying float vPx;
void main() {
#ifndef DICHT
  if (vPx > 3.5 && length(gl_PointCoord - 0.5) > 0.5) discard;
#endif
  gl_FragColor = vec4(vKleur, 1.0);
}`

export class Wolk {
  /** kop = { punten, min, max, maat }; url mag leeg zijn als je zelf data geeft. */
  constructor(kop, { url = null, max = kop.punten, data = null, duo = 1, stof = 0.03 } = {}) {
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
      uScan: { value: new THREE.Matrix4() }, uStap: { value: 0.02 }, uGrof: { value: (kop.stap || 0.03) * 2 }, uKant: { value: kop.kant ? 1 : 0 }, uSchaal: { value: 1000 },
      uMinPx: { value: 1.4 }, uMaxPx: { value: 4 }, uBouw: { value: 0 }, uPlat: { value: 0 }, uDeel: { value: 1 }, uLicht: { value: 1 }, uHelder: { value: 1 },
      uKleur: { value: 0 }, uDuo: { value: duo }, uVlak: { value: 0 }, uUiteen: { value: 0 }, uVinger: VINGER, uLoop: LOOP, uAdem: ADEM, uWolken: WOLKEN, uWarm: { value: 0 }, uRitme: { value: new THREE.Vector2(0.45 + 0.3 * Math.random(), 6.28 * Math.random()) }, uWervel: { value: new THREE.Vector4(0, 0, 0, 0) }, uDeur: { value: new THREE.Vector4(0, 0, 0, 0) }, uTijd: TIJD, uStof: { value: stof }, uMist: { value: 0 },
      uGlans: { value: new THREE.Vector3(1, 1, 1) },
    }
    const deel = { uniforms: this.u, vertexShader: vertex, fragmentShader: fragment }
    this.obj = new THREE.Points(geo, new THREE.ShaderMaterial({ ...deel, depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor }))
    this.obj.renderOrder = 2
    // het grove raster (een kwart van de punten, vooraan in het bestand) volstaat om af te dekken
    const grof = new THREE.BufferGeometry()
    grof.setAttribute('punt', this.attr)
    grof.setDrawRange(0, 0)
    this.dicht = new THREE.Points(grof, new THREE.ShaderMaterial({ ...deel, defines: { DICHT: 1 }, colorWrite: false }))
    this.dicht.frustumCulled = false
    this.dicht.renderOrder = 1
    this.dicht.visible = false
    this.obj.add(this.dicht)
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
    this.dicht.geometry.setDrawRange(0, Math.min(this.geladen, Math.ceil(this.kop.punten * (this.kop.stap ? 0.26 : 1))))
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
  return new Wolk({ punten: n, min, max, maat }, { data, duo: 0, stof: 0, ...opties })
}
