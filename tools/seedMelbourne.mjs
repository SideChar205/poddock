// Lays the game's Melbourne outline on the model with the fit from tools/fitMelbourne.mjs and writes tools/_seed.json (the seed of tools/refineMelbourneV2.mjs)
import fs from 'fs'
import { SEASON_TRACKS } from '../src/game/tracks.js'
import { buildTrack } from '../src/game/geometry.js'
const { best, cx, cz } = JSON.parse(fs.readFileSync('tools/_fit.json'))
const t = SEASON_TRACKS.find((x) => x.id === 'au-1996'); const raw = buildTrack(t.points, t.length, 3000)
const c = Math.cos(best.th), sn = Math.sin(best.th)
const P = raw.pts.map((p) => { const x0 = best.flip * (p[0] - cx) * best.s, z0 = (p[1] - cz) * best.s; return [x0 * c - z0 * sn + best.tx, x0 * sn + z0 * c + best.tz] })
fs.writeFileSync('tools/_seed.json', JSON.stringify(P))
console.log(P.length, JSON.stringify(P.filter((_, i) => i % 250 === 0).map((p) => p.map(Math.round))))
