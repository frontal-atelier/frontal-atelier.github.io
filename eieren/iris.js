// De Brusselse iris uit het logoblad, in stipjes. Ze staat achter het logo op het
// dak: je ziet ze alleen als je het gebouw buiten een halve toer draait.
import stippen from './iris.json'
import { wolkVan } from '../src/wereld/punten.js'

export default {
  start(w) {
    const m = 5.4 // hoogte in meter
    const p = []
    for (const [x, y] of stippen)
      for (let i = 0; i < 46; i++) {
        const a = Math.random() * 6.283
        const r = Math.sqrt(Math.random()) * 0.07
        p.push(-x * m + Math.cos(a) * r, y * m + Math.sin(a) * r, 0, 1, 0.82, 0.05)
      }
    const iris = wolkVan(p)
    iris.u.uBouw.value = 1
    iris.u.uGrootte.value = 0.035
    iris.obj.position.set(0, w.dak + 0.1, -4.6)
    iris.obj.visible = false
    w.groep.add(iris.obj)
    w.bijBeeld(() => {
      const achter = Math.cos(w.draai.yaw)
      iris.obj.visible = !w.actief && w.binnen < 0.3 && achter < 0.1
      iris.u.uSchaal.value = w.schil.u.uSchaal.value
      iris.u.uDeel.value = Math.min(1, Math.max(0, 0.1 - achter) * 1.6)
    })
  },
}
