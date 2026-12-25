// Het paneel naast (of op telefoon: onder) de ruimte.
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
const datum = (d) => (/^\d{4}-\d{2}-\d{2}/.test(d) ? new Date(`${d.slice(0, 10)}T12:00`).toLocaleDateString('nl-BE', { day: 'numeric', month: 'long', year: 'numeric' }) : d)

export function maakPaneel(el, { inhoud, plekken, urls, open, opVouw }) {
  let nu = null
  const smal = matchMedia('(max-width: 760px), (max-aspect-ratio: 9/10)')
  // zonder 3D valt er niets achter het paneel te zien, dus dan blijft het open
  const vouwbaar = () => smal.matches && !document.body.classList.contains('geen3d')

  function kaart(w, i) {
    const u = esc(urls[w.pad] || '')
    const beeld =
      w.soort === 'beeld' ? `<img src="${u}" alt="" loading="lazy">`
      : w.soort === 'video' ? `<video src="${u}#t=0.1" muted playsinline preload="metadata"></video>`
      : `<span class="blok">${{ geluid: 'Luister', inbed: 'Bekijk', tekst: 'Lees' }[w.soort]}</span>`
    const bij = [w.jaar, datum(w.datum)].filter(Boolean).join(', ')
    return `<li><button type="button" data-werk="${i}">${beeld}<strong>${esc(w.titel)}</strong>${bij ? `<small>${esc(bij)}</small>` : ''}</button></li>`
  }

  function toon(id) {
    const r = plekken[id]
    if (nu === id) return
    nu = id
    const dump = r.werk.some((w) => w.pad?.includes('/dumps/')) || id === 'toilet'
    // rechtstreeks naar elke andere ruimte, zonder langs buiten te moeten
    const reis = inhoud.gebouw.verdiepingen
      .map((v) => `<li><span class="nr" aria-hidden="true">${v.nummer}</span><div>${v.ruimtes.filter((b) => inhoud.ruimtes[b]).map((b) => `<a href="#/${b}"${b === id ? ' aria-current="page"' : ''}>${esc(inhoud.ruimtes[b].naam)}</a>`).join('')}</div></li>`)
      .join('')
    const map = `content/ruimtes/${id}/${id === 'toilet' ? 'dumps' : 'werk'}/`
    const leeg = id === 'inkom' || r.gang ? '' : `<p class="nota">${dump ? 'Nog geen dumps.' : 'Het werk volgt nog.'}${import.meta.env.DEV ? ` Zet foto's, video's of geluid in <code>${map}</code>` : ''}</p>`
    el.innerHTML = `
      <button class="kop" type="button" aria-expanded="true"><h2>${esc(r.naam)}</h2>${r.wat ? `<p>${esc(r.wat)}</p>` : ''}<span id="vouw"></span></button>
      <div class="lijf">
        ${r.tekst ? `<div class="tekst">${r.tekst}</div>` : ''}
        ${r.links.length ? `<ul class="links">${r.links.map(([l, u]) => `<li><a href="${esc(u)}"${/^https?:/.test(u) ? ' target="_blank" rel="noopener"' : ''}>${esc(l)}</a></li>`).join('')}</ul>` : ''}
        ${r.werk.length ? `<ul class="werk${dump ? ' breed' : ''}">${r.werk.map(kaart).join('')}</ul>` : leeg}
        ${r.schets ? '<p class="nota">Deze ruimte is voorlopig een schets. De echte scan volgt.</p>' : ''}
      </div>
      <nav class="reis" aria-label="Naar een andere ruimte"><ol>${reis}</ol></nav>`
    el.scrollTop = 0
    vouw(vouwbaar())
  }

  function vouw(dicht) {
    el.classList.toggle('dicht', dicht)
    const kop = el.querySelector('.kop')
    if (!kop) return
    kop.setAttribute('aria-expanded', String(!dicht))
    kop.tabIndex = vouwbaar() ? 0 : -1
    el.querySelector('#vouw').textContent = dicht ? 'Meer' : 'Minder'
    for (const d of el.querySelectorAll('.lijf, .reis')) d.inert = dicht && smal.matches
    if (dicht) el.scrollTop = 0
    opVouw?.()
  }

  el.addEventListener('click', (e) => {
    const w = e.target.closest('[data-werk]')
    if (w) return open(inhoud.ruimtes[nu], +w.dataset.werk)
    if (e.target.closest('.kop') && vouwbaar() && !geveegd) vouw(!el.classList.contains('dicht'))
  })
  // vegen op de kop: omhoog is open, omlaag is dicht
  let y0 = null
  let geveegd = false
  el.addEventListener('pointerdown', (e) => {
    geveegd = false
    if (e.target.closest('.kop')) y0 = e.clientY
  })
  addEventListener('pointerup', (e) => {
    if (y0 !== null && vouwbaar() && Math.abs(e.clientY - y0) > 24) {
      geveegd = true
      vouw(e.clientY > y0)
    }
    y0 = null
  })
  smal.addEventListener('change', () => nu && vouw(vouwbaar()))

  return {
    toon(id) {
      el.hidden = false
      el.classList.add('weg')
      toon(id)
      requestAnimationFrame(() => requestAnimationFrame(() => el.classList.remove('weg')))
    },
    wissel: toon,
    verberg() {
      nu = null
      el.classList.add('weg')
      setTimeout(() => nu || (el.hidden = true), 560)
    },
    get smal() { return smal.matches },
  }
}
