// Leest alles uit content/ en maakt er één object van voor de site.
// Gebruikt door vite.config.js (site) en scripts/check.mjs (controle).
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { join, extname, basename } from 'node:path'
import { parse } from 'yaml'
import { marked } from 'marked'
import { leesKop } from './wolk.mjs'

export const SOORT = {
  '.jpg': 'beeld', '.jpeg': 'beeld', '.png': 'beeld', '.webp': 'beeld', '.avif': 'beeld', '.gif': 'beeld',
  '.mp4': 'video', '.webm': 'video',
  '.mp3': 'geluid', '.m4a': 'geluid', '.ogg': 'geluid',
}
const NIET = {
  '.mov': 'Browsers spelen .mov niet betrouwbaar af. Zet om naar .mp4: npm run video -- "bestand.mov"',
  '.heic': 'Browsers tonen geen .heic. Bewaar de foto als .jpg.',
  '.wav': 'Te zwaar voor het web. Bewaar als .mp3 of .m4a.',
  '.tif': 'Browsers tonen geen .tif. Bewaar als .jpg.', '.tiff': 'Browsers tonen geen .tiff. Bewaar als .jpg.',
  '.psd': 'Browsers tonen geen .psd. Bewaar als .jpg of .png.',
}
const kopEnTekst = (pad) => {
  const s = readFileSync(pad, 'utf8').replace(/\r\n/g, '\n').replace(/^\uFEFF/, '')
  const m = s.match(/^---\n([\s\S]*?)\n?---\n?([\s\S]*)$/)
  return m ? [parse(m[1]) || {}, m[2].trim()] : [{}, s.trim()]
}
const html = (t) => (t ? marked.parse(t, { breaks: true }) : '')
const veilig = (u) => /^(https?:|mailto:|tel:)/i.test(String(u))
const mooi = (n) => {
  const t = n.replace(/[_-]+/g, ' ').trim()
  return t.charAt(0).toUpperCase() + t.slice(1)
}

export function leesInhoud(wortel) {
  const fouten = []
  const tips = []
  const gebouw = parse(readFileSync(join(wortel, 'content/gebouw.yml'), 'utf8'))
  const ruimtes = {}
  gebouw.gevel = { ...leesKop(join(wortel, 'content/gevel.bin')), pad: '/content/gevel.bin' }
  gebouw.pad = JSON.parse(readFileSync(join(wortel, 'content/looppad.json'), 'utf8'))
  for (const v of gebouw.verdiepingen)
    for (const id of v.ruimtes) {
      const map = join(wortel, 'content/ruimtes', id)
      const waar = `content/ruimtes/${id}`
      if (!existsSync(join(map, 'profiel.md'))) {
        fouten.push(`${waar}/profiel.md ontbreekt, maar "${id}" staat wel in content/gebouw.yml`)
        continue
      }
      let kop = {}
      let tekst = ''
      try {
        ;[kop, tekst] = kopEnTekst(join(map, 'profiel.md'))
      } catch (e) {
        fouten.push(`${waar}/profiel.md: het stuk tussen de streepjes klopt niet (${e.message.split('\n')[0]})`)
      }
      if (!kop.naam) fouten.push(`${waar}/profiel.md: "naam" ontbreekt`)
      const links = Object.entries(kop.links || {}).filter(([label, url]) => {
        if (veilig(url)) return true
        fouten.push(`${waar}/profiel.md: link "${label}" moet beginnen met https://, mailto: of tel:`)
        return false
      })
      const plek = gebouw.plaatsen?.[id]
      if (!['x', 'y', 'z'].every((a) => plek?.[a]?.length === 2 && plek[a][0] < plek[a][1])) fouten.push(`content/gebouw.yml: onder "plaatsen" ontbreekt de plaats van "${id}" (x, y en z, telkens van klein naar groot)`)
      let scan = null
      const bin = join(map, 'scan.bin')
      if (existsSync(bin)) scan = { ...leesKop(bin), pad: `/${waar}/scan.bin` }
      else fouten.push(`${waar}/scan.bin ontbreekt. Maak er een met: npm run scan -- "bestand.ply" ${id}`)

      const werk = []
      for (const vak of ['werk', 'dumps']) {
        const w = join(map, vak)
        if (!existsSync(w)) continue
        const bestanden = readdirSync(w).filter((f) => !f.startsWith('.'))
        const gebruikt = new Set()
        for (const f of bestanden) {
          const ext = extname(f).toLowerCase()
          const naam = basename(f, extname(f))
          if (NIET[ext]) fouten.push(`${waar}/${vak}/${f}: ${NIET[ext]}`)
          if (!SOORT[ext]) continue
          const mb = statSync(join(w, f)).size / 1e6
          if (mb > 95) fouten.push(`${waar}/${vak}/${f} is ${mb.toFixed(0)} MB; GitHub weigert bestanden boven 100 MB`)
          else if (mb > 25) tips.push(`${waar}/${vak}/${f} is ${mb.toFixed(0)} MB; verklein met: npm run video -- "${f}"`)
          let extra = {}
          let uitleg = ''
          if (bestanden.includes(`${naam}.md`)) {
            ;[extra, uitleg] = kopEnTekst(join(w, `${naam}.md`))
            gebruikt.add(`${naam}.md`)
          }
          const d = naam.match(/^(\d{4}-\d{2}-\d{2})[ _-]*(.*)$/)
          werk.push({ soort: SOORT[ext], pad: `/${waar}/${vak}/${f}`, titel: extra.titel || mooi(d ? d[2] || d[1] : naam), datum: extra.datum ? String(extra.datum) : d?.[1] || '', jaar: extra.jaar || '', link: veilig(extra.link) ? extra.link : '', plek: extra.plek || null, tekst: html(uitleg), sleutel: naam })
        }
        // losse .md-bestanden: een link of een video op Vimeo of YouTube
        for (const f of bestanden.filter((b) => b.endsWith('.md') && !gebruikt.has(b))) {
          const [extra, uitleg] = kopEnTekst(join(w, f))
          const naam = basename(f, '.md')
          const v = String(extra.video || '')
          const yt = v.match(/(?:youtu\.be\/|[?&]v=|shorts\/)([\w-]{11})/)
          const vm = v.match(/vimeo\.com\/(?:video\/)?(\d+)(?:\/(\w+))?/)
          if (v && !yt && !vm) fouten.push(`${waar}/${vak}/${f}: alleen video's van YouTube of Vimeo werken hier`)
          const inbed = yt ? `https://www.youtube-nocookie.com/embed/${yt[1]}` : vm ? `https://player.vimeo.com/video/${vm[1]}?dnt=1${vm[2] ? `&h=${vm[2]}` : ''}` : ''
          werk.push({ soort: inbed ? 'inbed' : 'tekst', inbed, titel: extra.titel || mooi(naam), jaar: extra.jaar || '', datum: extra.datum ? String(extra.datum) : '', link: veilig(extra.link) ? extra.link : '', tekst: html(uitleg), sleutel: naam })
        }
      }
      werk.sort((a, b) => (b.datum || '').localeCompare(a.datum || '') || a.sleutel.localeCompare(b.sleutel, 'nl', { numeric: true }))
      ruimtes[id] = { id, naam: String(kop.naam || id), wat: kop.wat || '', tekst: html(tekst), links, schets: Boolean(kop.schets === 'ja' || kop.schets === true), stel: kop.scan || {}, plekken: kop.plekken || {}, scan, werk, verdiep: v.naam }
    }
  gebouw.gangen ??= []
  for (const g of gebouw.gangen) if (!(g.id && !ruimtes[g.id] && g.naam && g.vanaf > 0 && g.vloer >= 0 && g.sta?.length === 2 && (g.ruimtes || []).every((id) => ruimtes[id]))) fouten.push(`content/gebouw.yml: onder "gangen" klopt "${g.id || g.naam || '?'}" niet (id, naam, vanaf, vloer, sta en bestaande ruimtes)`)
  const { deur } = gebouw
  if (deur && !(ruimtes[deur.ruimte] && deur.x?.length === 2 && deur.x[0] < deur.x[1] && deur.hoog > 0 && deur.na >= 0)) fouten.push('content/gebouw.yml: "deur" heeft een bestaande ruimte nodig, x van klein naar groot, en getallen bij hoog en na')
  return { gebouw, ruimtes, fouten, tips }
}
