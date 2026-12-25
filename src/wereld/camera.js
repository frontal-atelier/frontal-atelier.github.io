// De camera kent twee standen in één beschrijving: een vlak dat scherp in beeld
// staat (focus), hoe hoog dat vlak is (h) en de openingshoek (t = tan van de halve
// hoek). Buiten is de hoek piepklein: het gebouw is een vlakke, frontale tekening.
// Naar binnen gaan de hoek en het vlak samen open en ontstaat er diepte.
import * as THREE from 'three'

export const mengHoek = (a, b, t) => a + (((((b - a + Math.PI) % 6.283185307) + 6.283185307) % 6.283185307) - Math.PI) * t
const meng = (a, b, t) => a + (b - a) * t
export const zacht = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2)

export function mengPose(a, b, t) {
  return {
    f: a.f.map((v, i) => meng(v, b.f[i], t)),
    h: Math.exp(meng(Math.log(a.h), Math.log(b.h), t)),
    t: Math.exp(meng(Math.log(a.t), Math.log(b.t), t)),
    yaw: mengHoek(a.yaw, b.yaw, t),
    pitch: meng(a.pitch, b.pitch, t),
  }
}

/** Zoals zacht, maar gelijkmatiger: vertrekt meteen en maakt onderweg geen sprint. */
export const glij = (t) => 0.5 - 0.5 * Math.cos(Math.PI * Math.max(0, Math.min(1, t)))

/** Bezoeker (plek + kijkrichting) naar camerabeschrijving. */
export function poseVan(b, t, ver = 4) {
  const c = Math.cos(b.pitch)
  return { f: [b.x - Math.sin(b.yaw) * c * ver, b.y + Math.sin(b.pitch) * ver, b.z - Math.cos(b.yaw) * c * ver], h: ver * t, t, yaw: b.yaw, pitch: b.pitch }
}

const e = new THREE.Euler(0, 0, 0, 'YXZ')
/** vak = het vrije stuk van het scherm waar het beeld in moet passen. */
export function zetCamera(cam, p, vak, W, H) {
  const ver = p.h / p.t
  const c = Math.cos(p.pitch)
  cam.position.set(p.f[0] + Math.sin(p.yaw) * c * ver, p.f[1] - Math.sin(p.pitch) * ver, p.f[2] + Math.cos(p.yaw) * c * ver)
  cam.quaternion.setFromEuler(e.set(p.pitch, p.yaw, 0))
  cam.fov = (2 * Math.atan((p.t * H) / vak.h) * 180) / Math.PI
  cam.aspect = W / H
  cam.near = Math.max(0.05, ver * 0.35 - 2)
  cam.far = ver + 120
  cam.setViewOffset(W, H, W / 2 - (vak.x + vak.b / 2), H / 2 - (vak.y + vak.h / 2), W, H)
  cam.updateProjectionMatrix()
  cam.updateMatrixWorld()
}
