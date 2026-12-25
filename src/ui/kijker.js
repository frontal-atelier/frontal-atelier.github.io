// Eén werk schermvullend, met vorige en volgende.
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])

export function maakKijker(el, urls) {
  let lijst = []
  let i = 0
  const teken = () => {
    const w = lijst[i]
    const u = esc(urls[w.pad] || '')
    const beeld = {
      beeld: `<img src="${u}" alt="${esc(w.titel)}">`,
      video: `<video src="${u}" controls autoplay playsinline loop></video>`,
      geluid: `<audio src="${u}" controls autoplay></audio>`,
      inbed: `<iframe src="${esc(w.inbed)}" title="${esc(w.titel)}" allow="autoplay; fullscreen; picture-in-picture" allowfullscreen></iframe>`,
      tekst: '',
    }[w.soort]
    el.innerHTML = `
      <button id="sluit" type="button">Sluit</button>
      <div class="beeld">${beeld}</div>
      <div class="bij"><div class="tekst"><h3>${esc(w.titel)}${w.jaar ? `, ${esc(w.jaar)}` : ''}</h3>${w.tekst}${w.link ? `<a href="${esc(w.link)}" target="_blank" rel="noopener">${esc(w.link.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, ''))}</a>` : ''}</div>
      ${lijst.length > 1 ? '<div class="knoppen"><button type="button" data-stap="-1">Vorige</button><button type="button" data-stap="1">Volgende</button></div>' : ''}</div>`
  }
  const stap = (d) => {
    i = (i + d + lijst.length) % lijst.length
    teken()
  }
  el.addEventListener('click', (e) => {
    const s = e.target.closest('[data-stap]')
    if (s) {
      stap(+s.dataset.stap)
      el.querySelector(`[data-stap="${s.dataset.stap}"]`)?.focus()
    } else if (e.target.closest('#sluit')) el.close()
  })
  el.addEventListener('keydown', (e) => {
    if (e.target.closest('video, audio')) return
    if (e.key === 'ArrowRight') stap(1)
    if (e.key === 'ArrowLeft') stap(-1)
  })
  el.addEventListener('close', () => (el.innerHTML = ''))
  return (ruimte, n) => {
    lijst = ruimte.werk
    i = n
    teken()
    el.showModal()
  }
}
