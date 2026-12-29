# Frontal Atelier

Website of Frontal Atelier, a building of studios on Anspachlaan in Brussels. The site is a point cloud of the building itself: you start on the street, go in through the facade and walk from room to room.

**[frontal-atelier.github.io](https://frontal-atelier.github.io)**

> **Work in progress.** The building is in place. The work of the people in it is still being added.

| Floor | Studios |
| --- | --- |
| 2 | Victor (atelier), Laurens (photography), Stab & Peet (shared studio) |
| 1 | Paulo (Frontal studio, music), Michiel (studio) |
| 0 | Entrance |

## How it works

The interior was filmed on foot, reconstructed in [Postshot](https://www.jawset.com) and converted to point clouds. The facade is a point cloud made from a photograph.

- **Format.** A scan is stored as a compact binary file with 8 bytes per point: position, colour and the direction the surface faces. Points are ordered from coarse to fine, so a phone reads only the start of the file and still gets the whole room, with fewer points.
- **Rendering.** [three.js](https://threejs.org) with custom shaders. Points add up as light in a high dynamic range buffer, and a final pass adds glow, colour, grain and vignette.
- **Movement.** You can walk anywhere within half a metre of the path the camera filmed, so doors and stairs work without collision geometry.
- **Content.** Rooms and work are plain files in the repository. The site is static and has no backend.

## Running it locally

Requires [Node.js](https://nodejs.org) 20 or later.

```
npm install
npm run dev
```

`npm run build` writes the site to `dist/`. Every push to `main` is deployed to GitHub Pages.

## Structure

| Path | Contents |
| --- | --- |
| `content/` | Building layout, room profiles, scans and work |
| `src/wereld/` | The 3D building: point clouds, camera, movement, rendering |
| `src/ui/` | Room panel and media viewer |
| `scripts/` | Scan and video conversion, content checks |
| `eieren/` | Easter eggs |

Code comments and most names are in Dutch.

## Credits

Logo by Jordan Heuten.
