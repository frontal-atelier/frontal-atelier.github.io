// Klik op de wc-pot. De plek van de pot staat in content/ruimtes/toilet/profiel.md.
export default {
  start(w) {
    const k = w.kamers.toilet
    const pot = k?.info.plekken.pot
    if (!pot) return
    let bezig = false
    w.bijKlik('toilet', pot, async () => {
      if (bezig) return
      bezig = true
      const u = k.wolk.u.uWervel.value
      u.set(pot[0], 0.42, pot[2] + 0.2, 0)
      await w.animeer(2600, (t) => (u.w = t * t))
      await w.animeer(500, () => {})
      await w.animeer(1500, (t) => (u.w = (1 - t) ** 2))
      u.w = 0
      bezig = false
    })
  },
}
