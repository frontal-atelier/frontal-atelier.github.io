// Alle punten tellen hun licht bij elkaar op in een beeld met veel bereik.
// Hier wordt dat één foto: zachte gloed, koele schaduwen, filmkorrel en een vignet.
import * as THREE from 'three'

const vertex = /* glsl */ `
varying vec2 vUv;
void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }`

const fragment = /* glsl */ `
uniform sampler2D uBeeld;
uniform vec2 uMaat;
uniform float uGloed, uTijd, uBelicht, uTrap;
varying vec2 vUv;

// een vergroot mipbeeld, met vier stalen glad gemaakt
vec3 waas(float lod) {
  vec2 t = exp2(lod) / uMaat * 0.75;
  return 0.25 * (textureLod(uBeeld, vUv + t * vec2(1.0, 0.4), lod).rgb + textureLod(uBeeld, vUv + t * vec2(-0.4, 1.0), lod).rgb
    + textureLod(uBeeld, vUv + t * vec2(-1.0, -0.4), lod).rgb + textureLod(uBeeld, vUv + t * vec2(0.4, -1.0), lod).rgb);
}
float korrel(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }

void main() {
  vec3 k = textureLod(uBeeld, vUv, 0.0).rgb;
  vec3 g = waas(1.0 + uTrap) * 0.30 + waas(2.0 + uTrap) * 0.26 + waas(3.0 + uTrap) * 0.2 + waas(4.0 + uTrap) * 0.14 + waas(5.0 + uTrap) * 0.1;
  k += g * uGloed;
  k = 1.0 - exp(-k * uBelicht);
  // zwart is hier diep blauw, nooit leeg
  float l = dot(k, vec3(0.3, 0.59, 0.11));
  k = mix(vec3(l), k, 1.08);
  k = pow(max(k, 0.0), vec3(0.80, 0.77, 0.74));
  vec2 c = vUv - 0.5;
  float rand = smoothstep(0.95, 0.25, length(c * vec2(1.0, 0.85)) * 1.15);
  k = k * mix(0.55, 1.0, rand) + vec3(0.010, 0.014, 0.021) * (0.5 + 0.5 * rand);
  k += (korrel(gl_FragCoord.xy + fract(uTijd) * 61.0) - 0.5) * 0.022;
  gl_FragColor = vec4(k, 1.0);
}`

export class Licht {
  constructor(r) {
    this.r = r
    this.u = { uBeeld: { value: null }, uMaat: { value: new THREE.Vector2(1, 1) }, uGloed: { value: 0.9 }, uTijd: { value: 0 }, uBelicht: { value: 1.6 }, uTrap: { value: 1 } }
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3))
    const vlak = new THREE.Mesh(geo, new THREE.ShaderMaterial({ uniforms: this.u, vertexShader: vertex, fragmentShader: fragment, depthTest: false, depthWrite: false }))
    vlak.frustumCulled = false
    this.scene = new THREE.Scene().add(vlak)
    this.cam = new THREE.Camera()
    this.doel = null
  }

  maat(b, h, dpr) {
    this.doel?.dispose()
    this.doel = new THREE.WebGLRenderTarget(b, h, {
      type: THREE.HalfFloatType, format: THREE.RGBAFormat, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, depthBuffer: true, stencilBuffer: false,
    })
    this.u.uBeeld.value = this.doel.texture
    this.u.uMaat.value.set(b, h)
    this.u.uTrap.value = Math.log2(Math.max(1, dpr)) // de gloed is overal even breed
  }

  teken(scene, cam, tijd) {
    this.u.uTijd.value = tijd
    this.r.setRenderTarget(this.doel)
    this.r.clear()
    this.r.render(scene, cam)
    this.r.setRenderTarget(null)
    this.r.render(this.scene, this.cam)
  }
}
