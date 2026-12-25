// Maakt een video klaar voor het web en zet ze meteen in de juiste map.
//
//   npm run video -- "D:/clips/IMG_1234.mov" toilet "Lekkage"
//   npm run video -- "D:/clips/clip.mov" victor "Clip voor iemand"
//
// Zonder ruimte komt de .mp4 naast het origineel te staan. Vraagt ffmpeg.
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, statSync } from 'node:fs'
import { join, dirname, basename, extname } from 'node:path'
import { draai, ruimteMap, stop } from './gereedschap.mjs'

const [bron, ruimte, titel] = process.argv.slice(2)
if (!bron) stop('Gebruik: npm run video -- <bestand> [ruimte] ["titel"]')
if (!existsSync(bron)) stop(`Bestand niet gevonden: ${bron}`)
const naam = (titel || basename(bron, extname(bron))).replace(/[<>:"/\\|?*#%]/g, '').trim()
let uit = join(dirname(bron), `${naam}-web.mp4`)
if (ruimte) {
  const map = join(ruimteMap(ruimte), ruimte === 'toilet' ? 'dumps' : 'werk')
  mkdirSync(map, { recursive: true })
  uit = join(map, `${ruimte === 'toilet' ? `${new Date().toLocaleDateString('sv-SE')} ` : ''}${naam}.mp4`)
}
if (existsSync(uit)) stop(`Bestaat al: ${uit}`)
const HULP = 'ffmpeg ontbreekt. Installeer het met: winget install Gyan.FFmpeg (Windows) of brew install ffmpeg (Mac)'
const p = spawnSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=color_transfer', '-of', 'csv=p=0', bron], { encoding: 'utf8' })
if (p.error) stop(HULP)
// iPhone-video's zijn vaak HDR; zonder omrekening worden die flets in de browser
const hdr = /arib-std-b67|smpte2084/.test(p.stdout)
const filter = [hdr && 'zscale=t=linear:npl=100,format=gbrpf32le,zscale=p=bt709,tonemap=hable:desat=0,zscale=t=bt709:m=bt709:r=tv', "scale='if(gt(iw,ih),min(1920,iw),-2)':'if(gt(iw,ih),-2,min(1920,ih))':flags=lanczos,crop=trunc(iw/2)*2:trunc(ih/2)*2,format=yuv420p"].filter(Boolean).join(',')
draai('ffmpeg', ['-v', 'error', '-stats', '-i', bron, '-map', '0:v:0', '-map', '0:a:0?', '-map_metadata', '-1', '-vf', filter, '-c:v', 'libx264', '-crf', '24', '-preset', 'medium', '-c:a', 'aac', '-b:a', '128k', '-movflags', '+faststart', uit], HULP)
console.log(`\n  Klaar: ${uit} (${(statSync(uit).size / 1e6).toFixed(1)} MB)\n`)
