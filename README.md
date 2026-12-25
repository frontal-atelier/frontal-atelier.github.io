# Frontal Atelier

Het gebouw aan de Anspachlaan als pointcloud. Buiten sta je voor de gevel en schemeren de ruimtes erdoor. Stap binnen en je loopt door de echte scan, van de blauwe trap tot de achterkamer, met in elke ruimte het werk en de gegevens van wie er zit.

| Verdiep | Ruimtes |
| --- | --- |
| 2 | Victor, Laurens, Stab & Peet |
| 1 | Paulo (Frontal studio), Michiel, Toilet |
| 0 | Inkom |

## Iets toevoegen zonder te programmeren

Alles staat in `content/ruimtes/`, met één map per ruimte. Je kan dit volledig op github.com doen: open de juiste map, kies **Add file** en dan **Upload files**, sleep je bestanden erin en klik op **Commit changes**. Na een paar minuten staat het online.

**Foto, video of geluid:** zet het bestand in `werk/` van je eigen map. De bestandsnaam wordt de titel. Het verschijnt in je paneel en foto's en video's hangen ook aan de muur in je ruimte.

- Werkt: `.jpg` `.png` `.webp` `.gif` `.mp4` `.webm` `.mp3` `.m4a`
- Werkt niet: `.mov` `.heic` `.wav` `.tif` `.psd`. De controle zegt wat je ermee moet doen.
- Uploaden via de website van GitHub kan tot 25 MB per bestand.

**Meer uitleg bij een werk:** maak een tekstbestand met dezelfde naam. Naast `clip.mp4` zet je `clip.md`:

```
---
titel: Naam van het werk
jaar: 2026
link: https://voorbeeld.be
plek: [1.2, 1.6, -2.4, 0]
---
Een paar zinnen uitleg.
```

Alles is optioneel. `plek` hangt het werk op een vaste plaats: links/rechts, hoogte, diepte (in meter vanuit het midden van de ruimte) en draaiing in graden. Laat je het weg, dan zoekt het werk zelf een stuk muur.

**Video van Vimeo of YouTube:** maak een los `.md`-bestand met `titel:` en `video: https://vimeo.com/...` tussen de streepjes.

**Je profiel:** pas `profiel.md` in je map aan (naam, wat je doet, links, tekst).

**Een dump:** zet het bestand in `content/ruimtes/toilet/dumps/`. Begint de naam met een datum, zoals `2026-12-25 Lekkage.mp4`, dan staat de nieuwste bovenaan.

## Een scan van je ruimte

Zolang er geen scan is, toont de site een schets. Zo vervang je die.

**Heb je al een `.ply` uit Postshot?**

```
npm run scan -- "D:/scans/laurens.ply" laurens
```

Het script zet de vloer en muren recht, bepaalt de schaal en maakt er een klein bestand van dat ook op een telefoon snel laadt (700 MB wordt 5 MB). Verwijder daarna `schets: ja` uit `profiel.md` van die ruimte.

| Klopt er iets niet? | Voeg toe |
| --- | --- |
| Je kijkt naar de verkeerde muur | `--kijk 90`, `180` of `270` |
| De muren staan scheef | `--draai 12` (graden) |
| De ruimte is te groot of te klein | `--hoogte 3.4` (echte hoogte in meter) |
| De ruimte ligt op haar kant | `--op z`, `y` of `-z` |
| Het bestand is te zwaar | `--punten 400000` |

Fijner afstellen doe je in de browser: start `npm run dev`, open `http://localhost:5173/?stel#/laurens` en schuif tot het klopt. Het paneel geeft je de regels voor `profiel.md`.

**Heb je alleen een walkthrough-video?** Met Postshot op je computer, en aangemeld:

```
npm run opname -- "D:/opnames/laurens.mov" laurens --proef
npm run opname -- "D:/opnames/laurens.mov" laurens
```

De eerste is een snelle, ruwe test. De tweede is de echte. De originele scans blijven in `scans/` op je eigen computer en gaan niet naar GitHub.

Filmtips: loop traag en in lussen, hou elk hoekje minstens twee keer in beeld, zet belichting en scherpte vast, en doe alle lampen aan. Glas, spiegels en egale witte muren scannen slecht.

## Zelf draaien

Je hebt [Node.js](https://nodejs.org) 20 of hoger nodig.

```
npm install
npm run dev
```

| Commando | Wat het doet |
| --- | --- |
| `npm run check` | Kijkt alle inhoud na, met uitleg bij elke fout |
| `npm run build` | Maakt de site klaar in `dist/` |
| `npm run video -- "clip.mov" victor "Titel"` | Verkleint een video en zet ze in de juiste map (vraagt ffmpeg) |
| `npm run schets` | Tekent de schetsruimtes opnieuw |
| `npm run gevel` | Maakt de gevel opnieuw uit `scripts/gevel/gevel.jpg` (vraagt ffmpeg en de foto, die staat niet in de repo) |

## Een ruimte toevoegen of verplaatsen

De indeling staat in `content/gebouw.yml`. Maak een map in `content/ruimtes/` met een `profiel.md` en een scan, zet de naam in de lijst bij het juiste verdiep en geef de ruimte onder `plaatsen` haar plek in het gebouw.

Waar je kan lopen staat in `content/looppad.json`: punten op ooghoogte, `[x, hoogte, z]` in meter. Je kan overal tot een halve meter naast dat pad staan.

Alles komt uit scans, behalve het gangetje tussen de deur onder de trap en de studio van Michiel: dat is niet gefilmd en dus getekend. De trap van het toilet naar het tweede verdiep is een kopie van de trap eronder.

Blijft iemand buiten staan, dan licht de straatdeur na 10 seconden zacht geel op. Dat stel je in bij `deur` in `content/gebouw.yml`. In de gangen en op de trappen staat het verdiep in beeld; dat regelt `gangen` in hetzelfde bestand.

## Easter eggs

Elk bestand in `eieren/` is er een. Kopieer een bestaande en begin. Je krijgt de wereld binnen met onder meer:

- `w.bijTypen('woord', doe)`: iemand typt een woord
- `w.bijKlik('toilet', [x, hoogte, z, straal], doe)`: iemand klikt op een plek in een ruimte
- `w.bijLogo(5, doe)`: iemand tikt vijf keer op het logo
- `w.bijBeeld(doe)`: elk beeld opnieuw
- `w.animeer(1000, (t) => ...)`: `t` loopt van 0 naar 1

Er zitten er al drie in. Lees de bestanden niet als je ze zelf wil vinden.

## Online zetten

Bij elke wijziging op `main` bouwt GitHub de site en zet ze online via GitHub Pages. Eén keer instellen: **Settings**, **Pages**, en bij **Source** kies je **GitHub Actions**. Pages is gratis voor publieke repo's; voor een private repo heb je een betalend GitHub-plan nodig.

## Hoe het in elkaar zit

- `content/`: alles wat mensen aanpassen
- `src/wereld/`: het 3D-gebouw. `punten.js` laadt en tekent een pointcloud, `licht.js` maakt er één beeld van met gloed en korrel, `gebouw.js` zet de ruimtes op hun plaats, `pad.js` weet waar je kan lopen, `camera.js` doet de overgang van plat naar diep, `wereld.js` regelt kijken en stappen
- `src/ui/`: paneel, kijker en afstelhulp
- `scripts/`: scans, video's en controle

Een `scan.bin` bevat punten op een fijn raster, van grof naar fijn. Een telefoon leest alleen het begin en ziet zo de hele ruimte met minder punten. Elk punt onthoudt ook welke kant zijn vlak uitkijkt, zodat een muur waar je langs kijkt niet verdwijnt of uitbrandt.

Logo: Jordan Heuten.
