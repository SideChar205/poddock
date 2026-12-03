// Cars must never sit inside each other: on the road, a car is at least a car length behind the one ahead,
// unless the two are side by side in an overtaking move.
import * as C from '../src/game/career.js'
import { createRace, stepRace, qualifying } from '../src/game/race.js'
import { distanceAt } from '../src/game/profile.js'
import { SERIES } from '../src/game/series.js'
import { SEASON_TRACKS } from '../src/game/tracks.js'
let pass = 0, fail = 0, worst = Infinity
const ok = (c, m) => { if (c) pass++; else { fail++; if (fail < 8) console.log('FAIL', m) } }
for (let r = 0; r < 10; r++) {
  let c = C.newCareer({ teamName: 'T', color: '#e11d48', color2: '#fde047', length: 'short', slot: 1 })
  c = { ...c, series: 'wgp' }
  const series = SERIES.wgp
  const track = SEASON_TRACKS[(r * 3) % SEASON_TRACKS.length]
  const pre = C.strategyPresets(series.laps)
  let ent = C.entrants(c, [pre[0], pre[1]])
  const q = qualifying({ series, track, entrants: ent, seed: r })
  const by = Object.fromEntries(ent.map((e) => [e.id, e]))
  ent = q.map((x) => by[x.id])
  const race = createRace({ series, track, entrants: ent, seed: r })
  const g = race.geo
  let bad = 0
  for (let k = 0; k < 4000 && !race.done; k++) {
    stepRace(race, 0.5)
    const run = race.cars.filter((x) => !x.dnf && !x.finished && x.pitTimer <= 0 && x.progress > 0)
    for (const a of run) for (const b of run) {
      if (a === b || a.move || b.move || a.merging || b.merging || a.entering || b.entering) continue
      const da = distanceAt(g, a.progress) * g.length
      const db = distanceAt(g, b.progress) * g.length
      let d = Math.abs(da - db)
      d = Math.min(d, g.length - d)
      if (Math.abs(a.lane - b.lane) > 0.5) continue // side by side
      worst = Math.min(worst, d)
      if (d < 5.6) {
        bad++
        if (bad <= 2) console.log('  ', track.id, 't', race.t, a.driver.short, b.driver.short, 'd', d.toFixed(2), 'lanes', a.lane.toFixed(2), b.lane.toFixed(2), 'laps', a.lap, b.lap, 'sc', !!race.sc, 'prog', a.progress.toFixed(4), b.progress.toFixed(4))
      }
    }
  }
  ok(bad === 0, `${track.id}: ${bad} moments with cars inside each other`)
}
console.log('closest nose-to-tail gap (m):', worst.toFixed(2))
console.log(pass, 'passed', fail, 'failed')
