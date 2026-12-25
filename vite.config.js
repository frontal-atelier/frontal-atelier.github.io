import { defineConfig } from 'vite'
import { fileURLToPath } from 'node:url'
import { dirname } from 'node:path'
import { leesInhoud } from './scripts/inhoud.mjs'

const wortel = dirname(fileURLToPath(import.meta.url))
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])

// Maakt van de map content/ een module die de site kan inladen, en zet de
// bellenlijst al in de HTML: zoekmachines en trage telefoons zien ze meteen.
function inhoud() {
  const ID = '\0inhoud'
  return {
    name: 'inhoud',
    resolveId: (id) => (id === 'virtual:inhoud' ? ID : null),
    load(id) {
      if (id !== ID) return
      const { gebouw, ruimtes, fouten } = leesInhoud(wortel)
      for (const f of fouten) this.warn(f)
      return `export default ${JSON.stringify({ gebouw, ruimtes })}`
    },
    configureServer(server) {
      const kijk = (pad) => {
        if (!pad.replaceAll('\\', '/').includes('/content/')) return
        const m = server.moduleGraph.getModuleById(ID)
        if (m) server.moduleGraph.invalidateModule(m)
        server.ws.send({ type: 'full-reload' })
      }
      for (const e of ['add', 'change', 'unlink']) server.watcher.on(e, kijk)
    },
    transformIndexHtml(html) {
      const { gebouw, ruimtes } = leesInhoud(wortel)
      const lijst = gebouw.verdiepingen
        .map((v) => `<li><span class="nr" title="${esc(v.naam)}"><span aria-hidden="true">${esc(v.nummer)}</span><span class="stil">${esc(v.naam)}</span></span><ul>${v.ruimtes.filter((id) => ruimtes[id]).map((id) => `<li><a href="#/${esc(id)}" data-ruimte="${esc(id)}"><b>${esc(ruimtes[id].naam)}</b> <span>${esc(ruimtes[id].wat)}</span></a></li>`).join('')}</ul></li>`)
        .join('')
      return html.replaceAll('%NAAM%', esc(gebouw.naam)).replaceAll('%OMSCHRIJVING%', esc(gebouw.omschrijving)).replaceAll('%ADRES%', esc(gebouw.adres)).replace('<!--bellen-->', lijst)
    },
  }
}

export default defineConfig({
  base: './', // werkt zowel op een eigen domein als op naam.github.io/repo
  plugins: [inhoud()],
  build: { target: 'es2022', assetsInlineLimit: 0, chunkSizeWarningLimit: 900 },
})
