// Typ "frontal" op je toetsenbord, of tik vijf keer op het logo op het dak:
// alles klapt samen tot één frontaal vlak.
export default {
  start(w) {
    let bezig = false
    const plat = async () => {
      if (bezig) return
      bezig = true
      const veer = (t) => 1 - Math.pow(2, -9 * t) * Math.cos(t * 13)
      const buiten = !w.actief
      if (buiten) {
        // draai het gebouw schuin, dan zie je het echt dun worden
        w.draai.los = performance.now() + 3600
        w.draai.doelYaw = 0.75
        await w.animeer(700, () => {})
      }
      await w.animeer(900, (t) => (w.plat = veer(t)))
      await w.animeer(1300, () => {})
      await w.animeer(1100, (t) => (w.plat = 1 - veer(t)))
      w.plat = 0
      bezig = false
    }
    w.bijTypen('frontal', plat)
    w.bijLogo(5, plat)
  },
}
